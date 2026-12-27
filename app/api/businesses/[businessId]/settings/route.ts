import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  settingsPatchSchema,
  updateSettings,
} from '@/lib/services/business-settings';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string }> };

/**
 * PATCH /api/businesses/[businessId]/settings — the booking page's colour,
 * whether the salon takes bookings online, and whether stylists see the
 * day's takings. The takings are the owner's to share (P8), so only the
 * owner may change that one.
 */
export async function PATCH(request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  // Settings are the owner's and the manager's (#162).
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  const parsed = settingsPatchSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          type: 'VALIDATION_ERROR',
          userMessage: 'That setting can’t be changed that way.',
        },
      },
      { status: 400 }
    );
  }
  if (parsed.data.showTakingsToStaff !== undefined && access.role !== 'OWNER') {
    return NextResponse.json(
      {
        error: {
          type: 'FORBIDDEN',
          userMessage:
            'Only the owner can share the day’s sales with stylists.',
        },
      },
      { status: 403 }
    );
  }

  await updateSettings(access.businessId, parsed.data);
  return NextResponse.json({ ok: true });
}
