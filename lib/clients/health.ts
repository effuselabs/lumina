/**
 * Allergies and health details, kept apart from other notes (#283): for the
 * stylist who looks after the client, the owner and managers. Nobody else on
 * the team is sent them, no shared device is, and no email has them.
 */

/** As long as a note may be. */
export const HEALTH_MAX = 500;

/** `theirs`: a visit of the viewer's own, or a client they have one with. */
export const seesHealth = (role: string, theirs: boolean): boolean =>
  role === 'OWNER' || role === 'MANAGER' || theirs;

/** What the client's card says and what they said for this visit, once each. */
export function healthLines(
  ...said: (string | null | undefined)[]
): string | null {
  const lines = said.map(each => each?.trim()).filter(Boolean);
  return [...new Set(lines)].join('\n') || null;
}
