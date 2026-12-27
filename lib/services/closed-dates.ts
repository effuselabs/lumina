import { salonToday } from '@/lib/booking/booking-days';
import { clockMinutes } from '@/lib/calendar/working-hours';
import { prisma } from '@/lib/prisma';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { assertSeen, bookedVisits } from './booked-visits';
import { toDateKey } from './business-time';
import { day, seen } from './time-away';
import { dateColumn } from './working-day';

/**
 * Dates with hours of their own (#270): closed for a holiday, or closing
 * early on Christmas Eve. One `BusinessHoliday` row a day, which stands in
 * for the week's hours; days in a row with the same name and hours are shown
 * and removed as one.
 */

const MOST_DAYS = 62;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter both times.');

const nextDay = (date: string, days = 1) =>
  DateTime.fromISO(date, { zone: 'utc' }).plus({ days }).toFormat('yyyy-MM-dd');

export const closedDatesSchema = z
  .strictObject({
    from: day,
    until: day,
    name: z
      .string()
      .trim()
      .max(80, 'Keep the name under 80 characters.')
      .transform(name => name || null),
    /** Null when closed all day. */
    hours: z.strictObject({ open: time, close: time }).nullable(),
    seen,
  })
  .superRefine(({ from, until, hours }, context) => {
    const refuse = (message: string) =>
      context.addIssue({ code: z.ZodIssueCode.custom, message });
    if (until < from) refuse('The last day is before the first.');
    else if (until >= nextDay(from, MOST_DAYS)) {
      refuse('Up to two months at a time.');
    }
    if (hours && hours.open >= hours.close) {
      refuse('Closing time has to be after opening time.');
    }
  });

export type ClosedDatesInput = z.input<typeof closedDatesSchema>;

export interface ClosedDates {
  from: string;
  until: string;
  name: string | null;
  hours: { open: string; close: string } | null;
}

/** From today on, days in a row as one. */
export async function closedDates(
  businessId: string,
  today: string
): Promise<ClosedDates[]> {
  const rows = await prisma.businessHoliday.findMany({
    where: { businessId, date: { gte: dateColumn(today) } },
    select: {
      date: true,
      name: true,
      isClosed: true,
      openTime: true,
      closeTime: true,
    },
    orderBy: { date: 'asc' },
  });
  const spans: ClosedDates[] = [];
  for (const row of rows) {
    const date = toDateKey(row.date);
    const hours =
      !row.isClosed && row.openTime && row.closeTime
        ? { open: row.openTime, close: row.closeTime }
        : null;
    const last = spans.at(-1);
    if (
      last &&
      nextDay(last.until) === date &&
      last.name === row.name &&
      last.hours?.open === hours?.open &&
      last.hours?.close === hours?.close
    ) {
      last.until = date;
    } else {
      spans.push({ from: date, until: date, name: row.name, hours });
    }
  }
  return spans;
}

/** Which of these days the salon doesn't open: a date's own hours first. */
export async function closedAmong(
  salon: {
    id: string;
    businessHours: { dayOfWeek: number; isClosed: boolean }[];
  },
  days: string[]
): Promise<string[]> {
  if (days.length === 0) return [];
  const special = await closedDates(salon.id, days[0]);
  return days.filter(date => {
    const own = special.find(each => each.from <= date && date <= each.until);
    if (own) return !own.hours;
    const weekday = DateTime.fromISO(date, { zone: 'utc' }).weekday % 7;
    return salon.businessHours.some(
      day => day.dayOfWeek === weekday && day.isClosed
    );
  });
}

/** Close these dates, or give them their own hours, whatever they had. */
export async function saveClosedDates(
  businessId: string,
  { from, until, name, hours, seen: said }: z.output<typeof closedDatesSchema>,
  now: Date = new Date()
): Promise<void> {
  const { timezone } = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { timezone: true },
  });
  assertSeen(
    await bookedVisits(
      businessId,
      timezone,
      {
        from,
        until,
        lands: (_, visit) =>
          !hours ||
          visit.start < clockMinutes(hours.open) ||
          visit.end > clockMinutes(hours.close),
      },
      now
    ),
    said
  );

  const dates: string[] = [];
  for (let date = from; date <= until; date = nextDay(date)) dates.push(date);
  await prisma.$transaction([
    prisma.businessHoliday.deleteMany({
      where: {
        businessId,
        date: { gte: dateColumn(from), lte: dateColumn(until) },
      },
    }),
    prisma.businessHoliday.createMany({
      data: dates.map(date => ({
        businessId,
        date: dateColumn(date),
        name,
        isClosed: !hours,
        openTime: hours?.open ?? null,
        closeTime: hours?.close ?? null,
      })),
    }),
  ]);
}

export const openAgainSchema = z.object({ from: day, until: day });

/** Back to the week's hours. Days gone by keep what they were. */
export async function removeClosedDates(
  businessId: string,
  { from, until }: { from: string; until: string },
  now: Date = new Date()
): Promise<void> {
  const { timezone } = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { timezone: true },
  });
  const today = salonToday(timezone, now);
  await prisma.businessHoliday.deleteMany({
    where: {
      businessId,
      date: {
        gte: dateColumn(from > today ? from : today),
        lte: dateColumn(until),
      },
    },
  });
}
