import { prisma } from '@/lib/prisma';
import { revenueBetween, revenueEntries } from '@/lib/services/revenue';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { Prisma } from '@prisma/client';

/**
 * The one reading of revenue (#118, #267). It was payments less refunds while
 * refunds were stored with two different signs; now a refund is positive and
 * its type says which way it went, and tax and tips are never in it.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    sale: { findMany: jest.fn() },
    transaction: { findMany: jest.fn() },
  },
}));

const money = (amount: number) => new Prisma.Decimal(amount);
const window = [new Date('2026-10-01'), new Date('2026-10-02')] as const;
const at = new Date('2026-10-01T15:00:00Z');

const LINES = [
  { staffId: 'sam', amount: money(60) },
  { staffId: 'ari', amount: money(30) },
];

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.sale.findMany).mockResolvedValue([
    { takenAt: at, subtotal: money(90), lines: LINES },
  ]);
  asMock(prisma.transaction.findMany).mockResolvedValue([]);
});

describe('revenue', () => {
  it('takes a refund away, less the tax given back with it', async () => {
    // $10.50 back: $10.00 of the sale and $0.50 of its GST.
    asMock(prisma.transaction.findMany).mockResolvedValue([
      {
        createdAt: at,
        amount: money(10.5),
        refundedTaxes: [{ amount: money(0.5) }],
        sale: { lines: LINES },
      },
    ]);

    expect(await revenueBetween('business-1', ...window)).toBe(80);
    const [, refund] = await revenueEntries('business-1', ...window);
    expect(refund.byStaff).toEqual([
      { staffId: 'sam', amount: -667 },
      { staffId: 'ari', amount: -333 },
    ]);
  });

  it("asks only for this salon's sales, and none that were voided", async () => {
    await revenueBetween('business-1', ...window);

    const [start, end] = window;
    expect(asMock(prisma.sale.findMany).mock.calls[0][0].where).toEqual({
      businessId: 'business-1',
      voidedAt: null,
      takenAt: { gte: start, lt: end },
    });
    expect(
      asMock(prisma.transaction.findMany).mock.calls[0][0].where
    ).toMatchObject({
      businessId: 'business-1',
      type: 'REFUND',
      status: 'COMPLETED',
      sale: { voidedAt: null },
    });
  });
});
