import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { hoursSchema, saveHours } from '@/lib/services/business-settings';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string }> };

/**
 * PUT /api/businesses/[businessId]/settings/hours — the salon's week, all
 * seven days, written to the `BusinessHours` rows availability reads (#162).
 */
export async function PUT(request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  const parsed = hoursSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: {
          type: 'VALIDATION_ERROR',
          userMessage: issue?.message ?? 'Those hours can’t be saved.',
          day: typeof issue?.path[0] === 'string' ? issue.path[0] : undefined,
        },
      },
      { status: 400 }
    );
  }

  await saveHours(access.businessId, parsed.data);
  return NextResponse.json({ ok: true });
}
