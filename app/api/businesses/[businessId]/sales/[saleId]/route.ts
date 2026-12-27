import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  SaleError,
  correctSale,
  correctSaleSchema,
} from '@/lib/services/sales';
import { NextRequest, NextResponse } from 'next/server';

const refuse = (status: number, userMessage: string, type: string) =>
  NextResponse.json({ error: { type, userMessage } }, { status });

/**
 * PATCH /api/businesses/[businessId]/sales/[saleId] — void a sale or refund
 * some of it (#267). Open to the team here because a stylist may void a sale
 * they took today; `mayCorrect` decides who may do what.
 */
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ businessId: string; saleId: string }> }
) {
  const { businessId, saleId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = correctSaleSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return refuse(
      400,
      parsed.error.issues[0]?.message ?? 'Check the amounts, then try again.',
      'INVALID'
    );
  }
  try {
    await correctSale(access.businessId, saleId, access, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof SaleError) {
      return refuse(error.status, error.userMessage, error.type);
    }
    console.error('Correcting a sale failed:', error);
    return refuse(500, 'That didn’t save. Try again.', 'SYSTEM_ERROR');
  }
}
