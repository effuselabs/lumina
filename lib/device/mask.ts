/**
 * How a shared device (P6, #163) shows a client's details: enough to tell
 * two clients apart at the counter, not enough for a glance to take away.
 * Kept apart from the device's cookies so that only the screens that show
 * client details carry these.
 */

/**
 * "Amber Martinez" → "Amber M.": the first name and the first letter of the
 * last. One word stays as it is; extra spaces don't count.
 */
export function maskName(full: string): string {
  const words = full.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words[0] ?? '';
  const last = words.at(-1) ?? '';
  return `${words.slice(0, -1).join(' ')} ${Array.from(last)[0]}.`;
}

/** "(555) 123-4567" → "•••• 4567": only the last four digits. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length <= 4 ? '••••' : `•••• ${digits.slice(-4)}`;
}

/** "ana.ruiz@gmail.com" → "a•••@gmail.com": enough to tell two apart. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  return at < 1 ? '••••' : `${email[0]}•••${email.slice(at)}`;
}
