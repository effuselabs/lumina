import {
  type ClockWindow,
  salonWindow,
  workingWindows,
} from '@/lib/calendar/working-hours';
import { type AwayKind, awayOn, without } from '@/lib/calendar/time-away';
import { prisma } from '@/lib/prisma';
import { dayOfWeekFor, toDateKey } from './business-time';

/**
 * When the salon is open and who works, on one day. The one place that is
 * worked out (#303): the booking page, the desk, the calendar and a move all
 * ask here, so a time that is offered can be booked. Read fresh each time,
 * so a change to the hours shows on the next look.
 */

/** A `YYYY-MM-DD` day as a date column holds it. */
export const dateColumn = (date: string) => new Date(`${date}T00:00:00.000Z`);

/** A stretch of the day a stylist is away for (#270). */
export interface Away extends ClockWindow {
  id: string;
  staffId: string;
  kind: AwayKind;
  note: string | null;
  allDay: boolean;
}

export interface WorkingDay {
  /** The salon's hours that day, or null when it is closed. */
  salon: ClockWindow | null;
  /** Set when the date has hours of its own: a holiday, or closing early. */
  special: { name: string | null } | null;
  /** When each stylist works; empty when they don't. */
  stylists: Map<string, ClockWindow[]>;
  /** What was taken out of their hours, and what it was for. */
  away: Away[];
}

/** What to select of a time away to read it with `awayRule`. */
export const AWAY_RULE = {
  startDate: true,
  endDate: true,
  weekdays: true,
  startTime: true,
  endTime: true,
} as const;

export const awayRule = (row: {
  startDate: Date;
  endDate: Date | null;
  weekdays: number[];
  startTime: string | null;
  endTime: string | null;
}) => ({
  startDate: toDateKey(row.startDate),
  endDate: row.endDate && toDateKey(row.endDate),
  weekdays: row.weekdays,
  startTime: row.startTime,
  endTime: row.endTime,
});

export async function workingDay(
  businessId: string,
  date: string,
  staffIds?: string[]
): Promise<WorkingDay> {
  const dayOfWeek = dayOfWeekFor(date);
  // A date column is compared with the same date, never with the instants
  // the day starts and ends: west of Greenwich those touch two dates.
  const day = dateColumn(date);
  const [hours, holiday, staff] = await Promise.all([
    prisma.businessHours.findUnique({
      where: { businessId_dayOfWeek: { businessId, dayOfWeek } },
      select: { openTime: true, closeTime: true, isClosed: true },
    }),
    prisma.businessHoliday.findUnique({
      where: { businessId_date: { businessId, date: day } },
      select: { name: true, isClosed: true, openTime: true, closeTime: true },
    }),
    prisma.staff.findMany({
      where: { businessId, ...(staffIds && { id: { in: staffIds } }) },
      select: {
        id: true,
        staffAvailability: {
          where: {
            dayOfWeek,
            AND: [
              {
                OR: [{ effectiveDate: null }, { effectiveDate: { lte: day } }],
              },
              { OR: [{ expiryDate: null }, { expiryDate: { gte: day } }] },
            ],
          },
          select: { startTime: true, endTime: true },
        },
        staffAvailabilityOverrides: {
          where: { date: day },
          select: { isAvailable: true, startTime: true, endTime: true },
        },
        timeAway: {
          where: {
            startDate: { lte: day },
            OR: [{ endDate: null }, { endDate: { gte: day } }],
          },
          select: { id: true, kind: true, note: true, ...AWAY_RULE },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
  ]);

  // A date's own hours stand in for the week's.
  const salon = salonWindow(holiday ?? hours);
  const away: Away[] = [];
  const stylists = new Map(
    staff.map(person => {
      const usual = workingWindows(salon, {
        weekly: person.staffAvailability,
        override: person.staffAvailabilityOverrides[0] ?? null,
      });
      const theirs = person.timeAway.flatMap(row => {
        const window = awayOn(awayRule(row), date);
        return window ? [{ ...row, window }] : [];
      });
      for (const { id, kind, note, startTime, window } of theirs) {
        // All day is drawn over the hours they'd have worked; on a day they
        // don't work there is nothing to take out.
        const drawn = startTime
          ? window
          : usual.length && { start: usual[0].start, end: usual.at(-1)!.end };
        if (!drawn) continue;
        away.push({
          id,
          staffId: person.id,
          kind,
          note,
          allDay: !startTime,
          ...drawn,
        });
      }
      return [
        person.id,
        without(
          usual,
          theirs.map(({ window }) => window)
        ),
      ];
    })
  );
  return { salon, special: holiday && { name: holiday.name }, stylists, away };
}
