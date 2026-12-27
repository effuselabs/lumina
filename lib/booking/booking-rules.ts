/**
 * The timing rules the booking engine and the availability listing share
 * (`lib/services/booking-engine.ts`), so a time offered can be booked. Pure,
 * so the listing can import it without the engine's write path.
 */
export type BookingRules = 'online' | 'desk' | 'desk-any-time';

const SLOT_MINUTES = 15;
const MINUTE = 60 * 1000;

/**
 * The earliest start the rules allow at `now`. Online, the salon's notice
 * from now. At the desk, the start of the current quarter hour, so a walk-in
 * at 10:07 can still have the 10:00 row the calendar shows.
 */
export function earliestStart(
  rules: BookingRules,
  now: Date,
  minimumNoticeHours: number
): Date {
  if (rules === 'online') {
    return new Date(now.getTime() + minimumNoticeHours * 60 * MINUTE);
  }
  const slot = SLOT_MINUTES * MINUTE;
  return new Date(Math.floor(now.getTime() / slot) * slot);
}

/** The salon's notice for online bookings; the listing uses the same. */
export function onlineNoticeHours(
  config: { minimumNoticeHours: number } | null | undefined
): number {
  return config?.minimumNoticeHours ?? 0;
}

/**
 * Until when a client may move or cancel a visit online (#84), or null at a
 * salon that wants to be asked.
 */
export function changeableUntil(
  startTime: Date,
  config: { changeNoticeHours: number | null } | null | undefined
): Date | null {
  if (config?.changeNoticeHours == null) return null;
  return new Date(startTime.getTime() - config.changeNoticeHours * 60 * MINUTE);
}

/**
 * Who may book outside a stylist's hours at the desk. Owners and managers;
 * a setting to let stylists do it too belongs to Settings (stage 5e, #162).
 */
export function canBookAnyTime(role: string): boolean {
  return role === 'OWNER' || role === 'MANAGER';
}
