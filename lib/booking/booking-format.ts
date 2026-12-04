/**
 * How the booking page writes money, lengths of time and appointment times.
 * Times are always the salon's: a slot is an instant, and the salon's clock
 * is the only one it means anything on (#59).
 */

/** "$65", "$65.50": a price list shows no cents it does not have. */
export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

/** "45 min", "1 hr", "2 hr 30 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
}

/** "2:30 PM" at the salon. */
export function formatTime(instant: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: timezone,
  }).format(instant);
}

/** "Thursday, December 10" at the salon. */
export function formatDay(instant: Date, timezone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: timezone,
  }).format(instant);
}

/** "2:30 – 3:15 PM", or "11:30 AM – 12:15 PM" across noon. */
export function formatTimeRange(
  start: Date,
  end: Date,
  timezone: string
): string {
  const from = formatTime(start, timezone);
  const to = formatTime(end, timezone);
  const [fromClock, fromHalf] = from.split(' ');
  return fromHalf === to.split(' ')[1]
    ? `${fromClock} – ${to}`
    : `${from} – ${to}`;
}

export type PartOfDay = 'Morning' | 'Afternoon' | 'Evening';

/** Which part of the salon's day a time falls in. */
export function partOfDay(instant: Date, timezone: string): PartOfDay {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: timezone,
    }).format(instant)
  );
  if (hour < 12) return 'Morning';
  return hour < 17 ? 'Afternoon' : 'Evening';
}
