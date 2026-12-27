import { secureCookies } from '@/lib/security/served-over';
import { cookies } from 'next/headers';

/**
 * Signing out has to outlast answers already on their way (#247).
 *
 * The session lives in a cookie that every answer renews, and Today refreshes
 * itself each minute. An answer that landed just after signing out handed the
 * cookie back, so a shared tablet that had signed itself out after 30 minutes
 * was signed in again. Clearing the cookie can't prevent that. So signing out
 * also leaves a note of when, and a session begun before it is over, however
 * its cookie came back.
 */
const SIGNED_OUT_AT = 'lumina-signed-out-at';

/** The session's own length: past it a cookie handed back has expired too. */
export const SESSION_SECONDS = 24 * 60 * 60;

export async function rememberSignOut(): Promise<void> {
  (await cookies()).set(SIGNED_OUT_AT, String(Date.now()), {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookies(),
    path: '/',
    // An hour over, for an answer made as the sign-out was.
    maxAge: SESSION_SECONDS + 60 * 60,
  });
}

/** Whether this browser has signed out since the session began. */
export async function signedOutSince(signedInAt = 0): Promise<boolean> {
  const signedOutAt = Number((await cookies()).get(SIGNED_OUT_AT)?.value);
  return signedOutAt >= signedInAt;
}
