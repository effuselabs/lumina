import { canSendEmail } from '@/lib/email/provider';
import {
  clientAddress,
  resetLimits,
  takeAttempt,
} from '@/lib/security/attempts';
import { sendResetLink } from '@/lib/services/password-reset';
import { type NextRequest, NextResponse, after } from 'next/server';
import { z } from 'zod';

const schema = z.object({ email: z.string().trim().email().max(254) });

const refuse = (status: number, userMessage: string) =>
  NextResponse.json({ error: { userMessage } }, { status });

/**
 * POST /api/auth/forgot-password — email someone a link to choose a new
 * password (#166). Public: whoever asks can't sign in.
 *
 * The answer, and how long it takes, are the same whether or not there is an
 * account, so it is no way to find out who works here. That is why the
 * account is only looked for after answering.
 */
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return refuse(400, 'Enter your email, like name@example.com');
  }
  const { email } = parsed.data;
  if (!canSendEmail()) {
    return refuse(
      503,
      'This copy of Lumina can’t send email yet. Ask whoever looks after it.'
    );
  }
  try {
    const limits = resetLimits(email, clientAddress(request.headers));
    if (!(await takeAttempt(limits))) {
      return refuse(429, 'Too many tries. Wait an hour, then ask again.');
    }
  } catch (error) {
    console.error('[reset] The limit couldn’t be checked:', error);
    return refuse(500, 'That didn’t work. Try again in a minute.');
  }
  after(async () => {
    try {
      await sendResetLink(email);
    } catch (error) {
      // The name alone: a rendering error can quote the link.
      console.error(
        '[reset] The email couldn’t be sent:',
        error instanceof Error ? error.name : 'unknown error'
      );
    }
  });
  return NextResponse.json({ ok: true });
}
