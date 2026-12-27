/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import {
  SaleError,
  type TakeSale,
  correctSale,
  correctSaleSchema,
  takeSale,
  takeSaleSchema,
} from '@/lib/services/sales';

/**
 * Taking payment and putting it right (#267): the server works the money
 * out for itself and records only what agrees with it. That two people
 * can't take the same payment is proved against Postgres in
 * e2e/take-payment.spec.ts.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
    appointment: { findFirst: jest.fn() },
    business: { update: jest.fn() },
    sale: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    product: { findMany: jest.fn() },
    saleTax: { createMany: jest.fn() },
    taxRate: { findMany: jest.fn() },
    tillClose: { findFirst: jest.fn() },
    transaction: { create: jest.fn() },
  },
}));

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const VISIT = 'clvisitaaaaaaaaaaaaaaaaaa';
const CUT = 'clcutaaaaaaaaaaaaaaaaaaaa';
const COLOUR = 'clcolouraaaaaaaaaaaaaaaaa';
const WAX = 'clwaxaaaaaaaaaaaaaaaaaaaa';
const EMMA = 'clemmaaaaaaaaaaaaaaaaaaaa';
const MIKE = 'clmikeaaaaaaaaaaaaaaaaaaa';
const HOST = 'clhostaaaaaaaaaaaaaaaaaaa';
const SALE = 'clsaleaaaaaaaaaaaaaaaaaaa';
/** 2 PM in Winnipeg. */
const NOW = new Date('2026-12-27T19:00:00Z');

const paidByCard: TakeSale = {
  lines: [
    { serviceId: CUT, price: 6500 },
    { serviceId: COLOUR, price: 9000 },
  ],
  products: [],
  payments: [{ method: 'CARD', amount: 15500 }],
  tips: [],
  total: 15500,
};

const refusal = async (promise: Promise<unknown>): Promise<SaleError> => {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(SaleError);
  return error as SaleError;
};

const take = (change: Partial<TakeSale> = {}) =>
  takeSale(SALON, VISIT, HOST, { ...paidByCard, ...change }, NOW);

beforeEach(() => {
  jest.resetAllMocks();
  asMock(prisma.$transaction).mockImplementation((run: unknown) =>
    (run as (tx: typeof prisma) => unknown)(prisma)
  );
  asMock(prisma.appointment.findFirst).mockResolvedValue({
    id: VISIT,
    status: 'COMPLETED',
    staffId: EMMA,
    clientId: 'clclient',
    services: [
      {
        serviceId: CUT,
        serviceName: 'Cut',
        price: 65,
        assignedStaffId: null,
      },
      {
        serviceId: COLOUR,
        serviceName: 'Colour',
        price: 90,
        assignedStaffId: MIKE,
      },
    ],
  });
  asMock(prisma.sale.findFirst).mockResolvedValue(null);
  asMock(prisma.product.findMany).mockResolvedValue([]);
  asMock(prisma.taxRate.findMany).mockResolvedValue([]);
  asMock(prisma.business.update).mockResolvedValue({
    currency: 'CAD',
    lastSaleNumber: 7,
    staff: [{ id: EMMA }, { id: MIKE }],
  });
  asMock(prisma.sale.create).mockResolvedValue({ id: SALE, number: 7 });
});

const recorded = () => asMock(prisma.sale.create).mock.calls[0][0].data;

describe('taking payment', () => {
  it('records each service for whoever did it', async () => {
    expect(await take()).toEqual({ id: SALE, number: 7 });
    expect(recorded()).toMatchObject({
      businessId: SALON,
      number: 7,
      total: 155,
      takenById: HOST,
      lines: {
        create: [
          { name: 'Cut', staffId: EMMA, amount: 65 },
          { name: 'Colour', staffId: MIKE, amount: 90 },
        ],
      },
      transactions: {
        create: [{ type: 'PAYMENT', paymentMethod: 'CARD', amount: 155 }],
      },
    });
  });

  it('splits a payment, and keeps a tip for each stylist', async () => {
    await take({
      payments: [
        { method: 'CASH', amount: 5000 },
        { method: 'CARD', amount: 10500 },
      ],
      tips: [
        { staffId: EMMA, method: 'CASH', amount: 1000 },
        { staffId: MIKE, method: 'CARD', amount: 1500 },
      ],
    });
    const rows = recorded().transactions.create as Record<string, unknown>[];
    expect(
      rows.map(row => [row.type, row.paymentMethod, row.amount, row.staffId])
    ).toEqual([
      ['PAYMENT', 'CASH', 50, undefined],
      ['PAYMENT', 'CARD', 105, undefined],
      ['TIP', 'CASH', 10, EMMA],
      ['TIP', 'CARD', 15, MIKE],
    ]);
  });

  it('keeps what cash rounding took off', async () => {
    await take({
      lines: [
        { serviceId: CUT, price: 6502 },
        { serviceId: COLOUR, price: 9000 },
      ],
      payments: [{ method: 'CASH', amount: 15500 }],
      total: 15502,
    });
    expect(recorded()).toMatchObject({ total: 155.02, cashRounding: -0.02 });
  });

  it('charges each tax on what it applies to, products included', async () => {
    asMock(prisma.product.findMany).mockResolvedValue([
      { id: WAX, name: 'Wax' },
    ]);
    const tax = (id: string, rate: number, change: object) => ({
      id,
      name: id,
      rate,
      onServices: true,
      onProducts: true,
      choices: [],
      ...change,
    });
    asMock(prisma.taxRate.findMany).mockResolvedValue([
      tax('GST', 5, {}),
      // On products, and the colour alone among services.
      tax('PST', 7, {
        onServices: false,
        choices: [{ serviceId: COLOUR, productId: null, applies: true }],
      }),
    ]);
    // 155 + 2 × 20 = 195; 5% of 195 is 9.75, 7% of 130 is 9.10.
    await take({
      products: [{ productId: WAX, quantity: 2, price: 2000 }],
      payments: [{ method: 'CARD', amount: 21385 }],
      total: 21385,
    });
    expect(recorded()).toMatchObject({
      subtotal: 195,
      taxTotal: 18.85,
      total: 213.85,
      lines: {
        create: [
          { name: 'Cut', taxRateIds: ['GST'] },
          { name: 'Colour', taxRateIds: ['GST', 'PST'] },
          {
            kind: 'PRODUCT',
            productId: WAX,
            quantity: 2,
            unitPrice: 20,
            amount: 40,
            taxRateIds: ['GST', 'PST'],
          },
        ],
      },
      taxes: {
        create: [
          { name: 'GST', taxable: 195, amount: 9.75 },
          { name: 'PST', taxable: 130, amount: 9.1 },
        ],
      },
    });
  });

  it('records a visit that was free, with no payment', async () => {
    await take({
      lines: [
        { serviceId: CUT, price: 0 },
        { serviceId: COLOUR, price: 0 },
      ],
      payments: [],
      total: 0,
    });
    expect(recorded()).toMatchObject({
      total: 0,
      transactions: { create: [] },
    });
  });

  it.each([
    ['a total it doesn’t agree with', { total: 15400 }, 'TOTAL_CHANGED'],
    [
      'a service missing',
      { lines: paidByCard.lines.slice(1) },
      'TOTAL_CHANGED',
    ],
    [
      'a service that isn’t in the visit',
      { lines: [paidByCard.lines[0], { serviceId: MIKE, price: 9000 }] },
      'TOTAL_CHANGED',
    ],
    [
      'a product this salon doesn’t sell',
      { products: [{ productId: WAX, quantity: 1, price: 0 }] },
      'TOTAL_CHANGED',
    ],
    [
      'too little paid',
      { payments: [{ method: 'CARD', amount: 15000 }] },
      'NOT_SETTLED',
    ],
    [
      'too much paid',
      { payments: [{ method: 'CARD', amount: 16000 }] },
      'NOT_SETTLED',
    ],
    [
      'a tip for someone at another salon',
      { tips: [{ staffId: HOST, method: 'CASH', amount: 500 }] },
      'NOT_FOUND',
    ],
  ] as const)('refuses %s', async (_, change, type) => {
    const error = await refusal(take(change as Partial<TakeSale>));
    expect(error.type).toBe(type);
    expect(prisma.sale.create).not.toHaveBeenCalled();
  });

  it('refuses a visit that is paid already, or isn’t done', async () => {
    asMock(prisma.sale.findFirst).mockResolvedValue({ number: 3 });
    expect((await refusal(take())).userMessage).toContain('sale 3');

    asMock(prisma.appointment.findFirst).mockResolvedValue({
      id: VISIT,
      status: 'CONFIRMED',
      services: [],
    });
    expect((await refusal(take())).type).toBe('NOT_PAYABLE');

    asMock(prisma.appointment.findFirst).mockResolvedValue(null);
    expect((await refusal(take())).status).toBe(404);
  });

  it('takes whole, positive cents and nothing extra', () => {
    const parse = (change: object) =>
      takeSaleSchema.safeParse({ ...paidByCard, ...change }).success;
    expect(parse({})).toBe(true);
    expect(parse({ total: 1.5 })).toBe(false);
    expect(parse({ payments: [{ method: 'CARD', amount: -1 }] })).toBe(false);
    expect(parse({ payments: [{ method: 'CHEQUE', amount: 1 }] })).toBe(false);
    expect(parse({ businessId: SALON })).toBe(false);
  });
});

describe('putting a sale right', () => {
  const owner = { userId: 'clowner', role: 'OWNER' as const };
  const stored = {
    id: SALE,
    number: 7,
    total: 73.45,
    cashRounding: 0,
    currency: 'CAD',
    takenAt: new Date('2026-12-27T17:00:00Z'),
    takenById: HOST,
    voidedAt: null,
    appointmentId: VISIT,
    business: { timezone: 'America/Winnipeg' },
    taxes: [
      { taxRateId: 't1', name: 'GST', rate: 5, taxable: 65, amount: 3.25 },
      { taxRateId: 't2', name: 'RST', rate: 7, taxable: 65, amount: 4.55 },
      { taxRateId: 't3', name: 'X', rate: 1, taxable: 65, amount: 0.65 },
    ],
    transactions: [{ type: 'PAYMENT', amount: 73.45 }],
  };
  const correct = (
    viewer: Parameters<typeof correctSale>[2],
    input: Parameters<typeof correctSale>[3]
  ) => correctSale(SALON, SALE, viewer, input, NOW);
  const refund = (amount: number) =>
    ({
      action: 'refund',
      amount,
      method: 'CARD',
      reason: 'Too brassy',
    }) as const;

  beforeEach(() => {
    asMock(prisma.sale.findFirst).mockResolvedValue(stored);
    asMock(prisma.transaction.create).mockResolvedValue({ id: 'clrefund' });
  });

  it('voids it, saying who and why, and cancels its payments', async () => {
    await correct(
      { userId: HOST, role: 'STAFF' },
      { action: 'void', reason: 'Wrong client' }
    );
    expect(asMock(prisma.sale.update).mock.calls[0][0].data).toEqual({
      voidedAt: NOW,
      voidedById: HOST,
      voidReason: 'Wrong client',
      transactions: {
        updateMany: { where: {}, data: { status: 'CANCELLED' } },
      },
    });
  });

  it('refuses to void one from a day closed since', async () => {
    const voiding = { action: 'void', reason: 'Oops' } as const;
    asMock(prisma.tillClose.findFirst).mockResolvedValue({
      closedAt: new Date('2026-12-27T18:00:00Z'),
    });
    expect((await refusal(correct(owner, voiding))).status).toBe(403);
    // Closed before it was taken, the day was opened again by it.
    asMock(prisma.tillClose.findFirst).mockResolvedValue({
      closedAt: new Date('2026-12-27T16:00:00Z'),
    });
    await correct(owner, voiding);
    expect(prisma.sale.update).toHaveBeenCalledTimes(1);
  });

  it('refuses to void yesterday’s, or one with money already back', async () => {
    const voiding = { action: 'void', reason: 'Oops' } as const;
    asMock(prisma.sale.findFirst).mockResolvedValue({
      ...stored,
      // 11:30 PM the night before, in Winnipeg.
      takenAt: new Date('2026-12-27T04:30:00Z'),
    });
    expect((await refusal(correct(owner, voiding))).status).toBe(403);

    asMock(prisma.sale.findFirst).mockResolvedValue({
      ...stored,
      transactions: [...stored.transactions, { type: 'REFUND', amount: 5 }],
    });
    expect((await refusal(correct(owner, voiding))).status).toBe(403);
    expect(prisma.sale.update).not.toHaveBeenCalled();
  });

  it('refunds with its share of the tax', async () => {
    await correct(owner, refund(7345));
    expect(asMock(prisma.transaction.create).mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        type: 'REFUND',
        amount: 73.45,
        userId: 'clowner',
        description: 'Too brassy',
      })
    );
    const shares = asMock(prisma.saleTax.createMany).mock.calls[0][0].data as {
      amount: number;
      refundId: string;
    }[];
    expect(shares.map(share => share.amount)).toEqual([3.25, 4.55, 0.65]);
    expect(shares.every(share => share.refundId === 'clrefund')).toBe(true);
  });

  it('never gives back more than was paid, or lets a stylist', async () => {
    asMock(prisma.sale.findFirst).mockResolvedValue({
      ...stored,
      transactions: [...stored.transactions, { type: 'REFUND', amount: 70 }],
    });
    expect((await refusal(correct(owner, refund(400)))).type).toBe('TOO_MUCH');
    expect(
      (await refusal(correct({ userId: HOST, role: 'STAFF' }, refund(100))))
        .type
    ).toBe('NOT_ALLOWED');
    expect(prisma.transaction.create).not.toHaveBeenCalled();
  });

  it('wants a reason', () => {
    const parsed = correctSaleSchema.safeParse({ action: 'void', reason: ' ' });
    expect(parsed.error?.issues[0]?.message).toBe('Say why, in a few words.');
  });
});
