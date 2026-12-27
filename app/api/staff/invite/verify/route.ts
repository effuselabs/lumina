import {
  invalidInvitation,
  invitationFailure,
} from '@/lib/services/invitation-response';
import { readInvitation } from '@/lib/services/staff-invitations';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const schema = z.object({ token: z.string().min(1).max(200) });

/**
 * POST /api/staff/invite/verify — what an invitation offers, for the person
 * holding its token (#247). A POST although it changes nothing: a token in
 * the address would be written to every request log on the way.
 */
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return invalidInvitation('This link is missing part of its address.');
  }
  try {
    return NextResponse.json(await readInvitation(parsed.data.token));
  } catch (error) {
    return invitationFailure(error);
  }
}
