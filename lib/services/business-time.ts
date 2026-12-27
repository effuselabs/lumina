/**
 * Time in a business's own zone.
 *
 * A salon's hours are written as `"09:00"` and mean nine in the morning where
 * the salon is. Turning that into an instant with `Date.prototype.setHours`,
 * or reading an instant back with `getHours`/`getUTCHours`, uses whatever zone
 * the Node process happens to run in — so the same code gave different answers
 * on a developer's laptop, on a UTC container, and in CI, and the disagreement
 * was invisible wherever the two happened to match.
 *
 * These are the only conversions between a salon's wall clock and an instant.
 * Every service that reasons about business hours or staff availability uses
 * them.
 */

import { DateTime } from 'luxon';

/**
 * The calendar date a query is asking about, as `yyyy-MM-dd`.
 *
 * The API builds this Date with `new Date('2026-09-14')`, which is midnight
 * UTC — a label for a day, not an instant in anyone's day. Reading it back
 * with `getFullYear`/`getMonth`/`getDate` returns the previous day anywhere
 * west of Greenwich, which is the whole of "asking for Wednesday returned
 * Tuesday's slots". Read the label the way it was written: in UTC.
 */
export function toDateKey(date: Date): string {
  return DateTime.fromJSDate(date, { zone: 'utc' }).toFormat('yyyy-MM-dd');
}

/**
 * The salon's calendar date for a real instant.
 *
 * Distinct from `toDateKey`, and the distinction matters: an appointment at
 * 2026-09-15T00:00:00Z falls on Monday the 14th for a Los Angeles salon. Use
 * this for a moment in time, and `toDateKey` for a requested day.
 */
export function dateKeyIn(instant: Date, timezone: string): string {
  return DateTime.fromJSDate(instant).setZone(timezone).toFormat('yyyy-MM-dd');
}

/** `HH:MM` on a calendar date in the salon's zone, as an absolute instant. */
export function businessTimeToInstant(
  dateKey: string,
  time: string,
  timezone: string
): Date {
  const at = DateTime.fromFormat(`${dateKey} ${time}`, 'yyyy-MM-dd HH:mm', {
    zone: timezone,
  });
  if (!at.isValid) {
    throw new Error(`Invalid date or time: ${dateKey} ${time} in ${timezone}`);
  }
  return at.toJSDate();
}

/** The instants at which the salon's calendar day opens and closes out. */
export function businessDayBounds(
  dateKey: string,
  timezone: string
): { startOfDay: Date; endOfDay: Date } {
  const start = DateTime.fromISO(dateKey, { zone: timezone }).startOf('day');

  return {
    startOfDay: start.toUTC().toJSDate(),
    endOfDay: start.endOf('day').toUTC().toJSDate(),
  };
}

/** JavaScript's day numbering (0 = Sunday) for a `yyyy-MM-dd` calendar date. */
export function dayOfWeekFor(dateKey: string): number {
  return DateTime.fromISO(dateKey, { zone: 'utc' }).weekday % 7;
}

/**
 * Minutes past midnight on the salon's clock, for comparing an instant against
 * an `"HH:MM"` opening or closing time. Reading `getUTCHours()` instead
 * declares an 11:00 appointment at a
 * Los Angeles salon to be at 18:00 and rejects it for closing time.
 */
export function minutesIntoBusinessDay(
  instant: Date,
  timezone: string
): number {
  const local = DateTime.fromJSDate(instant).setZone(timezone);

  return local.hour * 60 + local.minute;
}
