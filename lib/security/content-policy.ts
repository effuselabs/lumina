/**
 * Where a page may load things from, and send things to (#70).
 *
 * If somebody ever gets a script into a page, through a client's name or a
 * salon's description, the browser refuses to run it: only scripts carrying
 * this request's nonce run, and what they load. `middleware.ts` makes a new
 * nonce for every page and Next.js puts it on its own scripts, which is why
 * every page is drawn per request (`app/layout.tsx` reads it).
 *
 * It runs in the Edge runtime, so nothing here may import anything Node-only.
 */

/**
 * Reported, not enforced, until staging has run on it (#70). The end-to-end
 * suite fails on any violation (`e2e/support/test.ts`), so what is left to
 * learn is what real browsers and their extensions add. To enforce it, drop
 * `-Report-Only`.
 */
export const CONTENT_POLICY_HEADER = 'Content-Security-Policy-Report-Only';

/** How the root layout learns the nonce for the one script it writes itself. */
export const NONCE_HEADER = 'x-nonce';

interface PolicyOptions {
  nonce: string;
  /** `next dev`: its hot reload needs eval and a socket. */
  development: boolean;
  /** Set where errors are reported (#100): violations go to the same place. */
  sentryDsn?: string;
}

export function contentPolicy({
  nonce,
  development,
  sentryDsn,
}: PolicyOptions): string {
  const sentry = sentryAddresses(sentryDsn);
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    // 'strict-dynamic' lets a trusted script load its own chunks. Browsers
    // that know it ignore 'self'; older ones use 'self' and the nonce.
    'script-src': [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(development ? ["'unsafe-eval'"] : []),
    ],
    // React writes style attributes, and a nonce can't cover an attribute.
    'style-src': ["'self'", "'unsafe-inline'"],
    // A salon's logo may be hosted anywhere (next.config.js, `images`).
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'font-src': ["'self'"],
    'connect-src': [
      "'self'",
      ...(sentry ? [sentry.origin] : []),
      ...(development ? ['ws:'] : []),
    ],
    'object-src': ["'none'"],
    'frame-src': ["'none'"],
    'frame-ancestors': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    ...(sentry && { 'report-uri': [sentry.reports] }),
  };
  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ');
}

/**
 * Sentry's address for events and for policy reports, both read off the DSN:
 * `https://KEY@HOST/PROJECT`, with a path before the project if self-hosted.
 */
function sentryAddresses(dsn: string | undefined) {
  const address = dsn ? parse(dsn) : undefined;
  if (!address) return undefined;
  const { origin, username, pathname } = address;
  const parts = pathname.split('/').filter(Boolean);
  const project = parts.pop();
  if (!username || !project) return undefined;
  const base = [origin, ...parts].join('/');
  return {
    origin,
    reports: `${base}/api/${project}/security/?sentry_key=${username}`,
  };
}

/** A policy that reports to nobody is better than no page at all. */
function parse(address: string): URL | undefined {
  try {
    return new URL(address);
  } catch {
    return undefined;
  }
}
