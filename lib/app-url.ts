/** An address on this server, for an email or a QR code to point at. */
export function appUrl(path: string): string {
  const origin = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
  return `${origin}${path}`;
}
