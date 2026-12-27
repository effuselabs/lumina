import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { closeTill, closeTillSchema } from '@/lib/services/till';
import { NextRequest, NextResponse } from 'next/server';

const REFUSED = {
  'not-yet': 'That day hasn’t come yet.',
  changed:
    'A sale or refund came in while you were counting. Check the new figures, then close the day.',
} as const;

/**
 * POST /api/businesses/[businessId]/till — close a day (#269). For owners
 * and managers, who are the ones shown the day's sales.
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

  const parsed = closeTillSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Check the amounts, then try again.' },
      { status: 400 }
    );
  }
  const result = await closeTill(access.businessId, access.userId, parsed.data);
  return result === 'closed'
    ? NextResponse.json({ ok: true }, { status: 201 })
    : NextResponse.json({ error: REFUSED[result] }, { status: 409 });
}
