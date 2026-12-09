import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { saveStaffWeek, staffWeekSchema } from '@/lib/services/staff-hours';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string; staffId: string }> };

/**
 * PUT /api/businesses/[businessId]/staff/[staffId]/hours — a stylist's own
 * week, all seven days (#232). Owners and managers only; the stylist must be
 * this salon's.
 */
export async function PUT(request: NextRequest, props: Params) {
  const { businessId, staffId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  const parsed = staffWeekSchema.safeParse(
    await request.json().catch(() => null)
  );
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

  const saved = await saveStaffWeek(access.businessId, staffId, parsed.data);
  if (!saved) {
    return NextResponse.json(
      { error: { type: 'NOT_FOUND', userMessage: 'No such stylist here.' } },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true });
}
