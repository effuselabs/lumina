/** What a salon may ask of its clients. Each is the owner's own words. */
export interface SalonPolicies {
  preparationInstructions?: string | null;
  cancellationPolicy?: string | null;
  noShowPolicy?: string | null;
}

/**
 * The policies a salon has written, titled the same way on its booking page
 * and in its emails. One it hasn't written is left out: Lumina never states a
 * salon's policy for it (docs/voice.md, #249).
 */
export function writtenPolicies(
  policies: SalonPolicies | undefined
): { title: string; text: string }[] {
  return [
    { title: 'Cancellations', text: policies?.cancellationPolicy },
    { title: 'Missed appointments', text: policies?.noShowPolicy },
    { title: 'Before you come in', text: policies?.preparationInstructions },
  ].flatMap(({ title, text }) =>
    text?.trim() ? [{ title, text: text.trim() }] : []
  );
}
