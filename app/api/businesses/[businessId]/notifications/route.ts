import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  listNotices,
  markNoticesRead,
} from '@/lib/services/staff-notifications';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

type Params = { params: Promise<{ businessId: string }> };

const markRead = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ ids: z.array(z.string().cuid()).min(1).max(50) }),
]);

/**
 * GET /api/businesses/[businessId]/notifications — the signed-in stylist's
 * latest notifications here, and how many are unread (#104). Someone who
 * isn't a stylist here has none.
 */
export async function GET(_request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const list = await listNotices(access.businessId, access.userId);
  return NextResponse.json(list ?? { unread: 0, notices: [] });
}

/**
 * PATCH /api/businesses/[businessId]/notifications — marks some (`ids`) or
 * all (`all: true`) of the signed-in stylist's own notifications read.
 */
export async function PATCH(request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = markRead.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          type: 'VALIDATION_ERROR',
          userMessage: 'Say which notifications to mark read.',
        },
      },
      { status: 400 }
    );
  }
  const unread = await markNoticesRead(
    access.businessId,
    access.userId,
    'all' in parsed.data ? 'all' : parsed.data.ids
  );
  return NextResponse.json({ unread: unread ?? 0 });
}
