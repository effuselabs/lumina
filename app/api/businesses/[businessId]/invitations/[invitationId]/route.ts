import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { invitationFailure } from '@/lib/services/invitation-response';
import {
  cancelInvitation,
  restoreInvitation,
  sendInvitationAgain,
} from '@/lib/services/staff-invitations';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string; invitationId: string }> };

/** POST — send a waiting invitation again (#247). Owners and managers only. */
export async function POST(_request: NextRequest, props: Params) {
  const { businessId, invitationId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  try {
    return NextResponse.json(
      await sendInvitationAgain(access.businessId, invitationId)
    );
  } catch (error) {
    return invitationFailure(error);
  }
}

/** DELETE — take a waiting invitation back. Owners and managers only. */
export async function DELETE(_request: NextRequest, props: Params) {
  const { businessId, invitationId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  try {
    await cancelInvitation(access.businessId, invitationId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return invitationFailure(error);
  }
}

/** PATCH — put a cancelled invitation back: its Undo. Owners and managers only. */
export async function PATCH(_request: NextRequest, props: Params) {
  const { businessId, invitationId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  try {
    await restoreInvitation(access.businessId, invitationId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return invitationFailure(error);
  }
}
