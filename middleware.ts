import { authConfig } from '@/auth.config';
import { isPublicRoute, isSignedInRoute } from '@/lib/auth/public-routes';
import {
  CONTENT_POLICY_HEADER,
  NONCE_HEADER,
  contentPolicy,
} from '@/lib/security/content-policy';
import { isSiteOnly, isSitePath } from '@/lib/site/site-only';
import NextAuth from 'next-auth';
import {
  type NextFetchEvent,
  type NextMiddleware,
  NextRequest,
  NextResponse,
} from 'next/server';

// Build an Edge-safe NextAuth instance from the provider-free config.
// Importing `auth` from '@/auth' here would pull bcryptjs and Prisma into
// the Edge Runtime, which cannot run them.
const { auth } = NextAuth(authConfig);

/** On to the page, with the request's headers as `middleware` left them. */
const proceed = ({ headers }: { headers: Headers }) =>
  NextResponse.next({ request: { headers } });

const app = auth(req => {
  const { pathname } = req.nextUrl;
  const session = req.auth;

  // Allow public routes. The list lives in lib/auth/public-routes so the
  // tenant-isolation test can read the same one.
  if (isPublicRoute(pathname)) {
    return proceed(req);
  }

  // Redirect to signin if not authenticated
  if (!session?.user) {
    const signInUrl = new URL('/auth/signin', req.url);
    signInUrl.searchParams.set('callbackUrl', pathname);
    return NextResponse.redirect(signInUrl);
  }

  // Allow authenticated users to access protected routes
  return proceed(req);
}) as unknown as NextMiddleware;

/**
 * The home page on its own (lib/site/site-only.ts): decided before NextAuth
 * is asked anything, since such a deployment has no secret to sign with.
 */
function site(req: NextRequest) {
  const { nextUrl, headers } = req;
  // One address for the page, the one search engines are given.
  const host = headers.get('host');
  if (host?.startsWith('www.')) {
    return NextResponse.redirect(`https://${host.slice(4)}/`, 308);
  }
  if (isSitePath(nextUrl.pathname)) return proceed(req);
  return nextUrl.pathname.startsWith('/api/')
    ? NextResponse.json({ error: 'Not found' }, { status: 404 })
    : NextResponse.redirect(new URL('/', nextUrl));
}

function route(req: NextRequest, event: NextFetchEvent) {
  if (isSiteOnly()) return site(req);

  const { pathname } = req.nextUrl;
  if (!isPublicRoute(pathname) && !isSignedInRoute(pathname)) {
    // Nothing at this address. Next's own path for app/not-found.tsx, and
    // decided here because NextAuth hands `app` a request whose origin is
    // NEXTAUTH_URL: a rewrite to that is a trip out to the network and back.
    return NextResponse.rewrite(new URL('/_not-found', req.url), {
      status: 404,
      request: { headers: req.headers },
    });
  }
  return app(req, event);
}

/**
 * Every page gets its own content policy (lib/security/content-policy.ts):
 * on the request, where Next.js looks for the nonce to put on its scripts, and
 * on the answer, for the browser. An API route answers with data, so it has
 * nothing for a policy to govern.
 */
export default async function middleware(
  req: NextRequest,
  event: NextFetchEvent
) {
  if (req.nextUrl.pathname.startsWith('/api/')) return route(req, event);

  const nonce = btoa(crypto.randomUUID());
  const policy = contentPolicy({
    nonce,
    development: process.env.NODE_ENV === 'development',
    sentryDsn: process.env.SENTRY_DSN,
  });
  const headers = new Headers(req.headers);
  headers.set(NONCE_HEADER, nonce);
  headers.set(CONTENT_POLICY_HEADER, policy);

  const answer = await route(new NextRequest(req, { headers }), event);
  answer?.headers.set(CONTENT_POLICY_HEADER, policy);
  return answer;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|public/).*)',
  ],
};
