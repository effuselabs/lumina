import {
  clearAttempts,
  clientAddress,
  signInLimits,
} from '@/lib/security/attempts';
import { resetPassword } from '@/lib/services/password-reset';
import { type NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const schema = z.object({
  token: z.string().min(1).max(200),
  password: z.string().min(8).max(200),
});

const refuse = (status: number, userMessage: string) =>
  NextResponse.json({ error: { userMessage } }, { status });

/**
 * POST /api/auth/reset-password — choose a new password with the link from
 * the email (#166). Public: the link is the check. It can't be guessed (256
 * random bits), so tries aren't counted.
 */
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, 'Use at least 8 characters.');
  try {
    const email = await resetPassword(parsed.data.token, parsed.data.password);
    if (!email) {
      return refuse(
        410,
        'This link has been used or has run out. Ask for a new one.'
      );
    }
    // They may be here because of too many wrong ones.
    await clearAttempts(signInLimits(email, clientAddress(request.headers)));
    return NextResponse.json({ ok: true });
  } catch (error) {
    // Not the message: a database error can quote the query it failed on.
    console.error(
      '[reset] The password wasn’t changed:',
      error instanceof Error ? error.name : 'unknown error'
    );
    return refuse(500, 'That didn’t work. Try again in a minute.');
  }
}
