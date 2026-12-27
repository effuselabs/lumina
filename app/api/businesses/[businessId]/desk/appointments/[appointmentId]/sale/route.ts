import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  SaleError,
  takeSale,
  takeSaleSchema,
  visitMoney,
} from '@/lib/services/sales';
import { NextRequest, NextResponse } from 'next/server';

type Params = {
  params: Promise<{ businessId: string; appointmentId: string }>;
};

const refuse = (status: number, userMessage: string, type: string) =>
  NextResponse.json({ error: { type, userMessage } }, { status });

/**
 * GET — what a visit costs and what has been paid for it (#267). Anyone on
 * the team, like the calendar it is opened from.
 */
export async function GET(_request: NextRequest, props: Params) {
  const { businessId, appointmentId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const money = await visitMoney(access.businessId, appointmentId, access);
  return money
    ? NextResponse.json(money)
    : refuse(404, 'That visit could not be found.', 'NOT_FOUND');
}

/** POST — record that it was paid. Whoever is at the desk takes payment. */
export async function POST(request: NextRequest, props: Params) {
  const { businessId, appointmentId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = takeSaleSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return refuse(400, 'Check the amounts, then try again.', 'INVALID');
  }
  try {
    const sale = await takeSale(
      access.businessId,
      appointmentId,
      access.userId,
      parsed.data
    );
    return NextResponse.json(sale, { status: 201 });
  } catch (error) {
    if (error instanceof SaleError) {
      return refuse(error.status, error.userMessage, error.type);
    }
    console.error('Taking payment failed:', error);
    return refuse(500, 'That didn’t save. Try again.', 'SYSTEM_ERROR');
  }
}
