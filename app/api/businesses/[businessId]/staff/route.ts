import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { addStylist, newStylistSchema } from '@/lib/services/add-stylist';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/businesses/[businessId]/staff — put a stylist on the calendar by
 * name, with no account (#276). Owners and managers only.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  const parsed = newStylistSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          type: 'VALIDATION_ERROR',
          userMessage: 'Check the name, then try again.',
        },
      },
      { status: 400 }
    );
  }
  return NextResponse.json(await addStylist(access.businessId, parsed.data), {
    status: 201,
  });
}
