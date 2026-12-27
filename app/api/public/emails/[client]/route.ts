import { clientFromLink } from '@/lib/booking/email-choices-link';
import { PublicEmailChoicesResponse } from '@/lib/booking/public-responses';
import { emailChoiceLimits, takeAttempt } from '@/lib/security/attempts';
import {
  type EmailChoices,
  changeEmailChoices,
} from '@/lib/services/email-choices';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const choices = z
  .strictObject({
    reminders: z.boolean().optional(),
    offers: z.boolean().optional(),
  })
  .refine(patch => Object.keys(patch).length > 0);

const refuse = (status: number, userMessage: string) =>
  NextResponse.json({ error: { userMessage } }, { status });

type Props = { params: Promise<{ client: string }> };

async function change(props: Props, patch: Partial<EmailChoices>) {
  const id = clientFromLink((await props.params).client);
  if (!id) return refuse(404, 'This link doesn’t open anyone’s choices.');
  try {
    if (!(await takeAttempt(emailChoiceLimits(id)))) {
      return refuse(429, 'That’s a lot of changes. Try again in 15 minutes.');
    }
    const saved = await changeEmailChoices(id, patch);
    if (!saved) return refuse(404, 'This link doesn’t open anyone’s choices.');
    return NextResponse.json(PublicEmailChoicesResponse.parse(saved));
  } catch (error) {
    console.error('A client’s email choices weren’t saved:', error);
    return refuse(500, 'That didn’t save. Try again in a moment.');
  }
}

/**
 * PATCH /api/public/emails/[client] — a client changes which emails they get
 * (#282). Public: no session, and the signed link from their email is the
 * check. It names one client of one salon.
 */
export async function PATCH(request: NextRequest, props: Props) {
  const parsed = choices.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, 'Choose again.');
  return change(props, parsed.data);
}

/**
 * POST — a mail app's own Unsubscribe button (RFC 8058), which only reminders
 * carry. It sends a fixed form body that says nothing we use. Never a GET:
 * mail scanners open every link they see.
 */
export async function POST(_request: NextRequest, props: Props) {
  return change(props, { reminders: false });
}
