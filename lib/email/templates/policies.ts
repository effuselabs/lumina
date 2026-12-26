import {
  type SalonPolicies,
  writtenPolicies,
} from '@/lib/booking/salon-policies';
import { email } from '@/lib/design/tokens';

const escapeHtml = (text: string) =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * What the salon asks of its clients, in the HTML-string templates. Empty
 * when it has asked for nothing. Free text an owner typed, so it is escaped.
 */
export function policiesHtml(policies: SalonPolicies | undefined): string {
  return writtenPolicies(policies)
    .map(
      ({ title, text }) =>
        `<p style="margin-top: 20px; color: ${email.html.bodyMuted}; font-size: 14px; white-space: pre-line;"><strong>${title}</strong><br>${escapeHtml(text)}</p>`
    )
    .join('\n');
}

/** The same, in plain text. */
export function policiesText(policies: SalonPolicies | undefined): string {
  return writtenPolicies(policies)
    .map(({ title, text }) => `${title.toUpperCase()}\n${text}`)
    .join('\n\n');
}
