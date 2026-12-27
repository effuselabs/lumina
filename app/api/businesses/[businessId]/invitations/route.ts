import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  invalidInvitation,
  invitationFailure,
} from '@/lib/services/invitation-response';
import {
  invitationSchema,
  inviteExistingStylist,
  inviteStylist,
  stylistInvitationSchema,
} from '@/lib/services/staff-invitations';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/businesses/[businessId]/invitations — invite someone to the team
 * and email them (#247). The answer says whether the email went out, with
 * the link to pass on when it didn't. With a `staffId` it is for a stylist
 * already on the calendar, and needs only their email (#276). Owners and
 * managers only.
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

  const body: unknown = await request.json().catch(() => null);
  const existing = stylistInvitationSchema.safeParse(body);
  const parsed = invitationSchema.safeParse(body);
  if (!existing.success && !parsed.success) {
    return invalidInvitation('Check the name, email and pay, then try again.');
  }

  try {
    const sent = existing.success
      ? await inviteExistingStylist(
          access.businessId,
          access.userId,
          existing.data
        )
      : await inviteStylist(access.businessId, access.userId, parsed.data!);
    return NextResponse.json(sent, { status: 201 });
  } catch (error) {
    return invitationFailure(error);
  }
}
