/**
 * `SITE_ONLY=true` makes a deployment serve Lumina's home page and nothing
 * else, so uselumina.app can show it before production exists (#167).
 *
 * The middleware answers every other address before any route runs, so such a
 * deployment needs no database, holds no accounts and has nothing to sign in
 * to. That matters because a fresh Lumina lets whoever arrives first create
 * the owner's account (lib/auth/signup-policy.ts): right for someone
 * installing their own copy, wrong for a public address nobody has set up.
 *
 * Runs in the Edge runtime: nothing here may import anything Node-only.
 */
export function isSiteOnly(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.SITE_ONLY === 'true';
}

/** The home page, what it is drawn and shared with, and the health check. */
const SITE_PATHS: readonly string[] = [
  '/',
  '/icon.svg',
  '/apple-icon.png',
  '/opengraph-image.png',
  '/robots.txt',
  '/api/health',
];

/** Exact paths only, so nothing beneath them comes along. */
export function isSitePath(pathname: string): boolean {
  return SITE_PATHS.includes(pathname);
}
