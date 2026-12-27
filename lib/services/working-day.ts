import {
  type ClockWindow,
  salonWindow,
  workingWindows,
} from '@/lib/calendar/working-hours';
import { prisma } from '@/lib/prisma';
import { dayOfWeekFor } from './business-time';

/**
 * When the salon is open and who works, on one day. The one place that is
 * worked out (#303): the booking page, the desk, the calendar and a move all
 * ask here, so a time that is offered can be booked. Read fresh each time,
 * so a change to the hours shows on the next look.
 */

/** A `YYYY-MM-DD` day as a date column holds it. */
const dateColumn = (date: string) => new Date(`${date}T00:00:00.000Z`);

export interface WorkingDay {
  /** The salon's hours that day, or null when it is closed. */
  salon: ClockWindow | null;
  /** When each stylist works; empty when they don't. */
  stylists: Map<string, ClockWindow[]>;
}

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
      select: { id: true },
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
        timeOffRequests: {
          where: {
            status: 'APPROVED',
            startDate: { lte: day },
            endDate: { gte: day },
          },
          select: { id: true },
        },
      },
    }),
  ]);

  const salon = holiday ? null : salonWindow(hours);
  return {
    salon,
    stylists: new Map(
      staff.map(person => [
        person.id,
        workingWindows(salon, {
          weekly: person.staffAvailability,
          override: person.staffAvailabilityOverrides[0] ?? null,
          away: person.timeOffRequests.length > 0,
        }),
      ])
    ),
  };
}
