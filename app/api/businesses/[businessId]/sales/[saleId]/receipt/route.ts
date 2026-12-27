import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { receiptLimits, takeAttempt } from '@/lib/security/attempts';
import { sendReceipt } from '@/lib/services/receipts';
import { SaleError } from '@/lib/services/sales';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const schema = z.object({
  /** Left out, it goes to the address the visit was booked with. */
  to: z
    .string()
    .trim()
    .email('Enter an email like name@example.com')
    .max(254)
    .optional(),
});

const refuse = (status: number, userMessage: string, type: string) =>
  NextResponse.json({ error: { type, userMessage } }, { status });

/**
 * POST /api/businesses/[businessId]/sales/[saleId]/receipt — email a sale's
 * receipt (#284). Anyone on the team, like taking the payment.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string; saleId: string }> }
) {
  const { businessId, saleId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return refuse(
      400,
      parsed.error.issues[0]?.message ?? 'Check the email, then try again.',
      'INVALID'
    );
  }
  try {
    if (!(await takeAttempt(receiptLimits(access.businessId, saleId)))) {
      return refuse(
        429,
        'That’s a lot of receipts. Try again later.',
        'TOO_MANY'
      );
    }
    await sendReceipt(access.businessId, saleId, parsed.data.to);
    return NextResponse.json({ sent: true });
  } catch (error) {
    if (error instanceof SaleError) {
      return refuse(error.status, error.userMessage, error.type);
    }
    console.error('A receipt failed:', error);
    return refuse(500, 'The receipt didn’t send. Try again.', 'SYSTEM_ERROR');
  }
}
