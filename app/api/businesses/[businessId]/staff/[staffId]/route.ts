import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  saveStaffDetails,
  staffDetailsSchema,
} from '@/lib/services/staff-details';
import { removeFromTeam } from '@/lib/services/leave-team';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string; staffId: string }> };

const refusal = (type: string, userMessage: string, status: number) =>
  NextResponse.json({ error: { type, userMessage } }, { status });

/**
 * PUT /api/businesses/[businessId]/staff/[staffId] — a stylist's name, title,
 * pay and role. Owners and managers only; what each may change is in
 * `saveStaffDetails`.
 */
export async function PUT(request: NextRequest, props: Params) {
  const { businessId, staffId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  const parsed = staffDetailsSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return refusal('VALIDATION_ERROR', 'Those details can’t be saved.', 400);
  }

  const saved = await saveStaffDetails(
    access.role,
    access.businessId,
    staffId,
    parsed.data
  );
  if (saved.ok) return NextResponse.json({ ok: true });
  return saved.reason === 'not-found'
    ? refusal('NOT_FOUND', 'No such stylist here.', 404)
    : refusal('FORBIDDEN', 'Only an owner can change that.', 403);
}

/** DELETE — take someone off the team. Their past visits stay. Owners only. */
export async function DELETE(_request: NextRequest, props: Params) {
  const { businessId, staffId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER'],
  });
  if (!access.ok) return access.response;

  const removed = await removeFromTeam(access.businessId, staffId);
  if (removed.ok) return NextResponse.json({ ok: true });
  return removed.reason === 'not-found'
    ? refusal('NOT_FOUND', 'They’re no longer on the team.', 404)
    : refusal('FORBIDDEN', 'An owner can’t be removed.', 403);
}
