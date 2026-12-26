/** The last day an invitation works, as the salon says it: "January 2". */
export function invitationUntil(
  expiresAt: Date | string,
  timeZone: string
): string {
  return new Date(expiresAt).toLocaleDateString('en-US', {
    timeZone,
    month: 'long',
    day: 'numeric',
  });
}
