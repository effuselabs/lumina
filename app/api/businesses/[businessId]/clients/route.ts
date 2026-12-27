import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { routeDevice } from '@/lib/device/device-cookies';
import { privateClients } from '@/lib/device/private-view';
import { clientBook } from '@/lib/services/client-book';
import {
  clientDetailsSchema,
  createClient,
} from '@/lib/services/client-details';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const query = z.object({
  q: z.string().trim().max(80).optional(),
  shown: z.coerce.number().int().min(0).max(100_000).optional(),
});

/**
 * GET /api/businesses/[businessId]/clients?q=&shown= — the client book
 * (#164), A to Z, a page at a time after the `shown` already on screen.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = query.safeParse(
    Object.fromEntries(new URL(request.url).searchParams)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Search for a name, phone number or email' },
      { status: 400 }
    );
  }

  const page = await clientBook(access.businessId, {
    query: parsed.data.q,
    shown: parsed.data.shown,
  });
  return NextResponse.json(
    routeDevice(request).shared
      ? { ...page, clients: privateClients(page.clients) }
      : page
  );
}

/**
 * POST /api/businesses/[businessId]/clients — add a client to the book.
 * Anyone at the salon may: the desk takes calls from new clients.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = clientDetailsSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: issue?.message ?? 'Check the details',
        field: issue?.path[0] ?? null,
      },
      { status: 400 }
    );
  }

  const result = await createClient(access.businessId, parsed.data);
  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.message,
        field: result.field,
        existingId: result.existingId,
      },
      { status: 409 }
    );
  }
  return NextResponse.json({ id: result.id }, { status: 201 });
}
