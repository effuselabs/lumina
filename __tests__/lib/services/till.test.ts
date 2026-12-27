import { prisma } from '@/lib/prisma';
import { closeTill } from '@/lib/services/till';

/** Closing the till keeps what the server works out, not what it is told (#269). */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    business: { findUniqueOrThrow: jest.fn() },
    sale: { findMany: jest.fn() },
    transaction: { findMany: jest.fn() },
    tillClose: { create: jest.fn() },
  },
}));

const asMock = (fn: unknown) => fn as jest.Mock;
const now = new Date('2026-12-28T03:00:00Z'); // 9 pm on the 27th in Winnipeg

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.business.findUniqueOrThrow).mockResolvedValue({
    timezone: 'America/Winnipeg',
  });
  asMock(prisma.sale.findMany).mockResolvedValue([]);
  asMock(prisma.transaction.findMany).mockResolvedValue([
    { type: 'PAYMENT', paymentMethod: 'CASH', amount: 80, staff: null },
  ]);
});

const count = {
  date: '2026-12-27',
  openingFloat: 10000,
  paidOut: 0,
  counted: 17500,
  expected: 18000,
  note: 'Gave change twice',
};

it('keeps the count beside what should have been there', async () => {
  await expect(closeTill('b1', 'u1', count, now)).resolves.toBe('closed');
  const { data } = asMock(prisma.tillClose.create).mock.calls[0][0];
  expect(data).toMatchObject({
    businessId: 'b1',
    closedById: 'u1',
    note: 'Gave change twice',
  });
  expect(Number(data.expected)).toBe(180);
  expect(Number(data.counted)).toBe(175);
  for (const read of [prisma.sale.findMany, prisma.transaction.findMany]) {
    expect(asMock(read).mock.calls[0][0].where.businessId).toBe('b1');
  }
});

it('refuses when a sale came in after the screen was opened', async () => {
  await expect(
    closeTill('b1', 'u1', { ...count, expected: 10000 }, now)
  ).resolves.toBe('changed');
  expect(prisma.tillClose.create).not.toHaveBeenCalled();
});

it('refuses a day that hasn’t come', async () => {
  await expect(
    closeTill('b1', 'u1', { ...count, date: '2026-12-28' }, now)
  ).resolves.toBe('not-yet');
  expect(prisma.tillClose.create).not.toHaveBeenCalled();
});
