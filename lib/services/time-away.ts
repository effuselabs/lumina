import { salonToday } from '@/lib/booking/booking-days';
import { canBookAnyTime } from '@/lib/booking/booking-rules';
import { AWAY_KINDS, type AwayRule, awayOn } from '@/lib/calendar/time-away';
import { prisma } from '@/lib/prisma';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { ScheduleError, assertSeen, bookedVisits } from './booked-visits';
import { AWAY_RULE, type Away, awayRule, dateColumn } from './working-day';

/**
 * Days off, sick days, breaks and blocked time (#270). Owners and managers
 * enter them for anyone; a stylist may block hours of their own day, and a
 * whole day off stays with whoever runs the salon. Why someone is away, and
 * the note, are only for those who run the salon and the person themselves.
 */

export const day = z.string().date('Pick a day.');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter both times.');

export const seen = z.array(z.string().max(40)).max(500).default([]);

export const timeAwaySchema = z
  .strictObject({
    kind: z.enum(AWAY_KINDS),
    startDate: day,
    endDate: day.nullable(),
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    startTime: time.nullable(),
    endTime: time.nullable(),
    note: z
      .string()
      .trim()
      .max(200, 'Keep the note under 200 characters.')
      .transform(note => note || null)
      .nullable(),
    seen,
  })
  .superRefine((away, context) => {
    const refuse = (message: string) =>
      context.addIssue({ code: z.ZodIssueCode.custom, message });
    if ((away.startTime === null) !== (away.endTime === null)) {
      refuse('Enter both times.');
    }
    // Zero-padded HH:MM and YYYY-MM-DD compare as text.
    if (away.startTime && away.endTime && away.startTime >= away.endTime) {
      refuse('It has to end after it starts.');
    }
    if (away.endDate && away.endDate < away.startDate) {
      refuse('The last day is before the first.');
    }
    if (!away.endDate && away.weekdays.length === 0) {
      refuse('Pick the days it repeats on.');
    }
  });

export type TimeAwayInput = z.input<typeof timeAwaySchema>;

export interface TimeAwayRecord extends AwayRule {
  id: string;
  kind: (typeof AWAY_KINDS)[number];
  note: string | null;
}

export interface Viewer {
  role: string;
  userId: string;
}

/** What someone else on the team sees: that they're away, and when. */
export type SeenAway = Omit<Away, 'kind'> & {
  kind: Away['kind'] | null;
  /** Whether this viewer may change it. */
  mine: boolean;
};

/** Each time away as this viewer may see it. `ownStaffId`: their column. */
export function awayAsSeenBy(
  away: Away[],
  role: string,
  ownStaffId: string | null
): SeenAway[] {
  const manages = canBookAnyTime(role);
  return away.map(each => {
    const own = each.staffId === ownStaffId;
    return {
      ...each,
      kind: manages || own ? each.kind : null,
      note: manages || own ? each.note : null,
      mine: manages || (own && !each.allDay),
    };
  });
}

/** The stylist, and whether this viewer may change this for them. */
async function authorise(
  businessId: string,
  staffId: string,
  viewer: Viewer,
  allDay: boolean
) {
  const stylist = await prisma.staff.findFirst({
    where: { id: staffId, businessId },
    select: {
      userId: true,
      displayName: true,
      business: { select: { timezone: true } },
    },
  });
  if (!stylist) throw new ScheduleError(404, 'No such stylist here.');
  if (!canBookAnyTime(viewer.role)) {
    if (stylist.userId !== viewer.userId) {
      throw new ScheduleError(403, 'You can only block your own time.');
    }
    if (allDay) {
      throw new ScheduleError(
        403,
        'Ask an owner or manager to enter a whole day off.'
      );
    }
  }
  return stylist;
}

const select = { id: true, kind: true, note: true, ...AWAY_RULE } as const;

async function findAway(businessId: string, staffId: string, id: string) {
  const row = await prisma.timeAway.findFirst({
    where: { id, businessId, staffId },
    select,
  });
  if (!row) throw new ScheduleError(404, 'That has already been removed.');
  return row;
}

/** What is entered for a stylist from today on, soonest first. */
export async function timeAwayFor(
  businessId: string,
  staffId: string,
  viewer: Viewer,
  now: Date = new Date()
): Promise<TimeAwayRecord[]> {
  const { business } = await authorise(businessId, staffId, viewer, false);
  const today = dateColumn(salonToday(business.timezone, now));
  const rows = await prisma.timeAway.findMany({
    where: {
      businessId,
      staffId,
      OR: [{ endDate: null }, { endDate: { gte: today } }],
    },
    select,
    orderBy: [{ startDate: 'asc' }, { startTime: 'asc' }],
  });
  return rows.map(row => ({
    id: row.id,
    kind: row.kind,
    note: row.note,
    ...awayRule(row),
  }));
}

/** Enter a time away, or change one with `id`. */
export async function saveTimeAway(
  businessId: string,
  staffId: string,
  viewer: Viewer,
  { seen: said, ...away }: z.output<typeof timeAwaySchema>,
  id?: string,
  now: Date = new Date()
): Promise<{ id: string }> {
  const { business } = await authorise(
    businessId,
    staffId,
    viewer,
    away.startTime === null
  );
  if (id) {
    const before = await findAway(businessId, staffId, id);
    await authorise(businessId, staffId, viewer, before.startTime === null);
  }

  assertSeen(
    await bookedVisits(
      businessId,
      business.timezone,
      {
        staffId,
        from: away.startDate,
        until: away.endDate,
        lands: (date, visit) => {
          const window = awayOn(away, date);
          return (
            window !== null &&
            window.start < visit.end &&
            window.end > visit.start
          );
        },
      },
      now
    ),
    said
  );

  const data = {
    ...away,
    startDate: dateColumn(away.startDate),
    endDate: away.endDate && dateColumn(away.endDate),
  };
  return id
    ? prisma.timeAway.update({ where: { id }, data, select: { id: true } })
    : prisma.timeAway.create({
        data: { ...data, businessId, staffId, createdById: viewer.userId },
        select: { id: true },
      });
}

/**
 * Take it away again. One that has already begun ends yesterday instead, so
 * the days gone by keep what happened on them.
 */
export async function removeTimeAway(
  businessId: string,
  staffId: string,
  viewer: Viewer,
  id: string,
  now: Date = new Date()
): Promise<void> {
  const row = await findAway(businessId, staffId, id);
  const { business } = await authorise(
    businessId,
    staffId,
    viewer,
    row.startTime === null
  );
  const today = salonToday(business.timezone, now);
  if (dateColumn(today) <= row.startDate) {
    await prisma.timeAway.delete({ where: { id: row.id } });
    return;
  }
  const yesterday = DateTime.fromISO(today, { zone: 'utc' })
    .minus({ days: 1 })
    .toFormat('yyyy-MM-dd');
  await prisma.timeAway.update({
    where: { id: row.id },
    data: { endDate: dateColumn(yesterday) },
  });
}
