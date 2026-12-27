import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { saveTax, taxSchema } from '@/lib/services/taxes';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/businesses/[businessId]/taxes — add a sales tax (#268). What the
 * salon charges is the owner's to say.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER'],
  });
  if (!access.ok) return access.response;

  const parsed = taxSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Check the details' },
      { status: 400 }
    );
  }
  return (await saveTax(access.businessId, parsed.data))
    ? NextResponse.json({ ok: true }, { status: 201 })
    : NextResponse.json(
        { error: 'That’s as many taxes as a salon can have.' },
        { status: 409 }
      );
}
