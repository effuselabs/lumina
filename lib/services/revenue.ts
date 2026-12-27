import { prisma } from '@/lib/prisma';
import { fromCents, splitCents, toCents } from '@/lib/sales/totals';

/**
 * What the salon earned, read one way everywhere (#123, #267): sales less
 * refunds, before tax and tips. Tax is the government's and tips are the
 * stylists', so neither is the salon's revenue. A voided sale never counts,
 * and a refund counts on the day it was given, not the day of the sale.
 */
export interface RevenueEntry {
  at: Date;
  /** Cents: a sale adds, a refund takes away. */
  amount: number;
  /** Who earned it, by the sale's lines; the shares add up to `amount`. */
  byStaff: { staffId: string | null; amount: number }[];
}

const lines = {
  select: { staffId: true, amount: true },
  orderBy: { position: 'asc' },
} as const;

/** Every sale and refund in [start, end). */
export async function revenueEntries(
  businessId: string,
  start: Date,
  end: Date
): Promise<RevenueEntry[]> {
  const [sales, refunds] = await Promise.all([
    prisma.sale.findMany({
      where: {
        businessId,
        voidedAt: null,
        takenAt: { gte: start, lt: end },
      },
      select: { takenAt: true, subtotal: true, lines },
    }),
    prisma.transaction.findMany({
      where: {
        businessId,
        type: 'REFUND',
        status: 'COMPLETED',
        createdAt: { gte: start, lt: end },
        sale: { voidedAt: null },
      },
      select: {
        createdAt: true,
        amount: true,
        refundedTaxes: { select: { amount: true } },
        sale: { select: { lines } },
      },
    }),
  ]);

  return [
    ...sales.map(sale => ({
      at: sale.takenAt,
      amount: toCents(sale.subtotal),
      byStaff: sale.lines.map(line => ({
        staffId: line.staffId,
        amount: toCents(line.amount),
      })),
    })),
    ...refunds.map(refund => {
      const tax = refund.refundedTaxes.reduce(
        (sum, each) => sum + toCents(each.amount),
        0
      );
      const amount = toCents(refund.amount) - tax;
      const sold = refund.sale?.lines ?? [];
      // Part of a sale isn't anyone's in particular: everyone on it gives
      // back their share.
      const shares = splitCents(
        amount,
        sold.map(line => toCents(line.amount))
      );
      return {
        at: refund.createdAt,
        amount: -amount,
        byStaff: sold.map((line, index) => ({
          staffId: line.staffId,
          amount: -shares[index],
        })),
      };
    }),
  ];
}

/** Revenue in [start, end), in the salon's currency. */
export async function revenueBetween(
  businessId: string,
  start: Date,
  end: Date
): Promise<number> {
  const entries = await revenueEntries(businessId, start, end);
  return fromCents(entries.reduce((sum, entry) => sum + entry.amount, 0));
}
