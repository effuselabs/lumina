/**
 * Shared devices (P6, #163): a front-desk tablet that clients can see and
 * that several people use. Marked at sign-in, remembered per device in a
 * cookie the server reads, so a page arrives already private rather than
 * flashing a full name first.
 *
 * It is a privacy convenience, not a security boundary: anyone at the device
 * can sign in without ticking the box. What it guards against is the glance
 * of the client at the counter, and the screen left signed in.
 *
 * No imports: the sign-in form, the dashboard shell and the server all read
 * this.
 */

/** Present, as "1", on a device marked shared. */
export const SHARED_DEVICE_COOKIE = 'lumina-shared-device';
/** "off" or "on"; unset means off on a shared device and on elsewhere. */
export const GLASS_COOKIE = 'lumina-glass';
/** "reduce" to stop the interface's own motion on this device. */
export const MOTION_COOKIE = 'lumina-motion';

/** Idle this long and the privacy screen covers everything. */
export const PRIVACY_AFTER_MS = 2 * 60 * 1000;
/** Idle this long and the session ends. */
export const SIGN_OUT_AFTER_MS = 30 * 60 * 1000;
/** How long the privacy screen warns before it signs out. */
const SIGN_OUT_WARNING_MS = 60 * 1000;

/** About 400 days: as long as a browser keeps a cookie. */
const A_LONG_TIME = 400 * 24 * 60 * 60;

/** A cookie this device keeps for itself, readable by the server. */
export function deviceCookie(name: string, value: string | null): string {
  return value === null
    ? `${name}=; Path=/; Max-Age=0; SameSite=Lax`
    : `${name}=${value}; Path=/; Max-Age=${A_LONG_TIME}; SameSite=Lax`;
}

export interface DevicePreferences {
  shared: boolean;
  glass: boolean;
  reduceMotion: boolean;
}

/** What a device's cookies say, by name; anything unrecognised is the default. */
export function devicePreferences(
  read: (name: string) => string | undefined
): DevicePreferences {
  const shared = read(SHARED_DEVICE_COOKIE) === '1';
  const glass = read(GLASS_COOKIE);
  return {
    shared,
    glass: glass === 'on' ? true : glass === 'off' ? false : !shared,
    reduceMotion: read(MOTION_COOKIE) === 'reduce',
  };
}

export type IdleState = 'open' | 'covered' | 'warning' | 'signed-out';

/**
 * Where a shared device stands, after `idleMs` with nobody touching it:
 * open; covered by the privacy screen; covered and warning that it will
 * sign out; or due to sign out.
 */
export function idleState(idleMs: number): IdleState {
  if (idleMs >= SIGN_OUT_AFTER_MS) return 'signed-out';
  if (idleMs >= SIGN_OUT_AFTER_MS - SIGN_OUT_WARNING_MS) return 'warning';
  if (idleMs >= PRIVACY_AFTER_MS) return 'covered';
  return 'open';
}
