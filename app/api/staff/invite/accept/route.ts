import {
  invalidInvitation,
  invitationFailure,
} from '@/lib/services/invitation-response';
import { acceptInvitation } from '@/lib/services/staff-invitations';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const schema = z.object({
  token: z.string().min(1).max(200),
  // Left out by someone joining with the account they already have.
  name: z.string().trim().min(1).max(100).optional(),
  // How long a new one has to be is checked once we know it is new.
  password: z.string().min(1).max(200),
});

/** POST /api/staff/invite/accept — join the salon that sent the invitation. */
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return invalidInvitation('Enter your name and a password.');
  }
  const { token, ...person } = parsed.data;
  try {
    await acceptInvitation(token, person);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return invitationFailure(error);
  }
}
