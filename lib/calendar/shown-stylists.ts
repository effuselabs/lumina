/**
 * Whose columns the calendar shows (#275), remembered on this device in a
 * cookie, so the page arrives already drawn that way. It keeps who is
 * hidden, not who is shown: someone who joins the team appears without
 * anyone having to find them.
 */

export const HIDDEN_STYLISTS_COOKIE = 'lumina-calendar-hidden';

/** Four kilobytes is all a cookie holds; this is well under it. */
const MOST = 100;
const A_YEAR = 365 * 24 * 60 * 60;

export function hiddenStylists(cookie: string | undefined): string[] {
  return (cookie ?? '')
    .split('.')
    .filter(id => /^[a-z0-9]{20,32}$/.test(id))
    .slice(0, MOST);
}

/** Sent only with this salon's calendar, not with every request. */
export function hiddenStylistsCookie(businessSlug: string, ids: string[]) {
  const kept = ids.slice(0, MOST);
  return `${HIDDEN_STYLISTS_COOKIE}=${kept.join('.')}; Path=/dashboard/${businessSlug}/appointments/calendar; Max-Age=${kept.length ? A_YEAR : 0}; SameSite=Lax`;
}

/** Everyone but the hidden; everyone, if that would leave nobody. */
export function shownStylists<Stylist extends { id: string }>(
  stylists: Stylist[],
  hidden: readonly string[]
): Stylist[] {
  const shown = stylists.filter(stylist => !hidden.includes(stylist.id));
  return shown.length > 0 ? shown : stylists;
}
