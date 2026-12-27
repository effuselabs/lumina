import { prisma } from '@/lib/prisma';
import type { EmploymentType } from '@prisma/client';

/**
 * Calculates total revenue for a business in a date range
 */
export async function calculateBusinessRevenue(
  businessId: string,
  startDate: Date,
  endDate: Date,
  filters?: {
    staffId?: string;
    employmentType?: EmploymentType;
  }
): Promise<{
  totalRevenue: number;
  totalRefunds: number;
  netRevenue: number;
  transactionCount: number;
  averageTransactionAmount: number;
}> {
  const where: any = {
    businessId,
    createdAt: {
      gte: startDate,
      lte: endDate,
    },
    status: 'COMPLETED',
  };

  if (filters?.staffId) where.staffId = filters.staffId;
  if (filters?.employmentType)
    where.staffEmploymentType = filters.employmentType;

  const [payments, refunds] = await Promise.all([
    prisma.transaction.findMany({
      where: { ...where, type: 'PAYMENT' },
      select: { amount: true },
    }),
    prisma.transaction.findMany({
      where: { ...where, type: 'REFUND' },
      select: { amount: true },
    }),
  ]);

  const totalRevenue = payments.reduce(
    (sum, t) => sum + t.amount.toNumber(),
    0
  );
  // Refunds are stored negative by the seed and its validator, positive by
  // createRefund. Summing magnitudes is right under either convention;
  // summing raw amounts let a negative refund *add* to revenue.
  const totalRefunds = refunds.reduce(
    (sum, t) => sum + Math.abs(t.amount.toNumber()),
    0
  );
  const netRevenue = totalRevenue - totalRefunds;
  const transactionCount = payments.length;
  const averageTransactionAmount =
    transactionCount > 0 ? totalRevenue / transactionCount : 0;

  return {
    totalRevenue,
    totalRefunds,
    netRevenue,
    transactionCount,
    averageTransactionAmount,
  };
}
