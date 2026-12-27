/**
 * The address a request came from, or null when nothing says.
 *
 * `X-Real-IP` is what Railway's edge sets. Without it, the last entry of
 * `X-Forwarded-For` is the one the nearest proxy added; the first is whatever
 * the sender claimed, so it is never used.
 */
export function clientAddress(headers: Headers): string | null {
  const real = headers.get('x-real-ip')?.trim();
  if (real) return real;
  return headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || null;
}
