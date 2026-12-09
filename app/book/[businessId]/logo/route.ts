import { storedLogo } from '@/lib/services/business-settings';
import { NextRequest } from 'next/server';

type Params = { params: Promise<{ businessId: string }> };

/**
 * GET /book/[businessId]/logo — a salon's logo, as uploaded in Settings and
 * re-encoded there (#162).
 *
 * Public, under `/book/`, as the booking page it sits on is: the page, a
 * client's email and a link preview all load it without a session. It
 * returns one image the salon chose to publish and nothing else. The URL
 * Lumina hands out carries a version (`?v=`) that changes with the pixels,
 * so it can be cached for good.
 */
export async function GET(_request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const logo = await storedLogo(businessId);
  if (!logo) return new Response('Not found', { status: 404 });

  return new Response(Buffer.from(logo.png), {
    headers: {
      'Content-Type': 'image/png',
      'Content-Length': String(logo.png.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Last-Modified': logo.updatedAt.toUTCString(),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
