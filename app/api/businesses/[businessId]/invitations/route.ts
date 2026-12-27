import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  invalidInvitation,
  invitationFailure,
} from '@/lib/services/invitation-response';
import {
  invitationSchema,
  inviteStylist,
} from '@/lib/services/staff-invitations';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/businesses/[businessId]/invitations — invite someone to the team
 * and email them (#247). The answer says whether the email went out, with
 * the link to pass on when it didn't. Owners and managers only.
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

  const parsed = invitationSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return invalidInvitation('Check the name, email and pay, then try again.');
  }

  try {
    return NextResponse.json(
      await inviteStylist(access.businessId, access.userId, parsed.data),
      { status: 201 }
    );
  } catch (error) {
    return invitationFailure(error);
  }
}
