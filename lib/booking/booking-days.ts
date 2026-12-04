/**
 * The days a client can pick on the booking page, as the salon's calendar
 * has them: `YYYY-MM-DD` strings, the form the availability API takes.
 *
 * Every step is done on the date itself, never on an instant read in the
 * visitor's zone. The calendar this replaces built its cells at the
 * visitor's midnight and fought that all the way (#92, `date-param.ts`): a
 * visitor east of the salon saw tomorrow as today. Here the server says what
 * day it is at the salon, and the rest is arithmetic on dates.
 */

export interface BookingDay {
  /** `YYYY-MM-DD`, the salon's calendar day. */
  date: string;
  /** 0 = Sunday … 6 = Saturday, as `BusinessHours.dayOfWeek` counts. */
  weekday: number;
}

/** Today's date where the salon is, as `YYYY-MM-DD`. */
export function salonToday(timezone: string, now: Date = new Date()): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function utcNoon(date: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Not a YYYY-MM-DD date: ${date}`);
  return new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)
  );
}

/** `count` consecutive days from `first`. */
export function bookingDays(first: string, count: number): BookingDay[] {
  const start = utcNoon(first);
  return Array.from({ length: count }, (_, offset) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + offset);
    return { date: day.toISOString().slice(0, 10), weekday: day.getUTCDay() };
  });
}

/** How a day reads on the page: "Thu" over "10", and "Thursday, December 10" in full. */
export function dayLabels(date: string) {
  const noon = utcNoon(date);
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(
      noon
    );
  return {
    weekday: part({ weekday: 'short' }),
    day: noon.getUTCDate(),
    month: part({ month: 'long', year: 'numeric' }),
    full: part({ weekday: 'long', month: 'long', day: 'numeric' }),
  };
}
