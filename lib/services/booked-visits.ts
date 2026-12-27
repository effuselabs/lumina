import type { ClockWindow } from '@/lib/calendar/working-hours';
import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import {
  businessDayBounds,
  dateKeyIn,
  minutesIntoBusinessDay,
} from './business-time';
import { BLOCKING_STATUSES } from './visit-parts';

/**
 * The visits a change to the schedule would land on (#270): someone booked
 * into what is about to become a day off or a closed date. They are said
 * before it is saved, and stay booked: moving or cancelling them is the
 * salon's to do, with the client.
 */

export interface BookedVisit {
  id: string;
  /** `YYYY-MM-DD` and minutes past midnight, on the salon's clock. */
  date: string;
  start: number;
  clientName: string;
  stylist: string;
  what: string;
}

export async function bookedVisits(
  businessId: string,
  timezone: string,
  {
    staffId,
    from,
    until,
    lands,
  }: {
    staffId?: string;
    /** `YYYY-MM-DD`; `until` null for everything after. */
    from: string;
    until: string | null;
    /** Whether a stretch of a day is in the way. */
    lands: (date: string, window: ClockWindow) => boolean;
  },
  now: Date
): Promise<BookedVisit[]> {
  const start = businessDayBounds(from, timezone).startOfDay;
  const parts = await prisma.appointmentPart.findMany({
    where: {
      ...(staffId && { staffId }),
      endTime: { gt: start > now ? start : now },
      ...(until && {
        startTime: { lte: businessDayBounds(until, timezone).endOfDay },
      }),
      appointment: { businessId, status: { in: BLOCKING_STATUSES } },
    },
    select: {
      startTime: true,
      endTime: true,
      staff: { select: { displayName: true } },
      appointment: {
        select: {
          id: true,
          clientName: true,
          client: { select: { firstName: true, lastName: true } },
          services: {
            select: { serviceName: true },
            orderBy: { serviceOrder: 'asc' },
          },
        },
      },
    },
    orderBy: { startTime: 'asc' },
  });

  const clean = (value: string) => InputSanitizer.sanitizeString(value);
  const found = new Map<string, BookedVisit>();
  for (const { startTime, endTime, staff, appointment } of parts) {
    if (found.has(appointment.id)) continue;
    const date = dateKeyIn(startTime, timezone);
    const begins = minutesIntoBusinessDay(startTime, timezone);
    const ends = begins + (endTime.getTime() - startTime.getTime()) / 60000;
    if (!lands(date, { start: begins, end: ends })) continue;
    const { client } = appointment;
    found.set(appointment.id, {
      id: appointment.id,
      date,
      start: begins,
      clientName: clean(
        client
          ? `${client.firstName} ${client.lastName}`.trim()
          : (appointment.clientName ?? 'Walk-in')
      ),
      stylist: clean(staff.displayName),
      what: appointment.services
        .map(service => clean(service.serviceName))
        .join(', '),
    });
  }
  return [...found.values()];
}

/** Why a change to the schedule wasn't saved, in words for the screen. */
export class ScheduleError extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    readonly userMessage: string,
    /** Booked in the way, and not yet said. */
    readonly visits?: BookedVisit[]
  ) {
    super(userMessage);
    this.name = 'ScheduleError';
  }
}

/** Refuse until whoever is saving has seen every visit in the way. */
export function assertSeen(visits: BookedVisit[], seen: string[]): void {
  if (visits.some(visit => !seen.includes(visit.id))) {
    throw new ScheduleError(
      409,
      visits.length === 1
        ? 'One visit is booked then.'
        : `${visits.length} visits are booked then.`,
      visits
    );
  }
}
