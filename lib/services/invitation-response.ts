import { InvitationError } from '@/lib/services/staff-invitations';
import { NextResponse } from 'next/server';

/**
 * How the invitation routes answer when something is wrong.
 *
 * Only an unexpected error's name and code are logged. A database error's
 * message can quote the query it failed on, and here that query holds the
 * token.
 */
export function invitationFailure(error: unknown): NextResponse {
  if (error instanceof InvitationError) {
    return NextResponse.json(
      { error: { userMessage: error.userMessage } },
      { status: error.status }
    );
  }
  const code =
    error && typeof error === 'object' && 'code' in error ? error.code : '';
  // eslint-disable-next-line no-console
  console.error(
    '[invitations] Unexpected failure:',
    error instanceof Error ? error.name : 'unknown error',
    code
  );
  return NextResponse.json(
    { error: { userMessage: 'That didn’t work. Try again in a minute.' } },
    { status: 500 }
  );
}

export function invalidInvitation(userMessage: string): NextResponse {
  return NextResponse.json({ error: { userMessage } }, { status: 400 });
}
