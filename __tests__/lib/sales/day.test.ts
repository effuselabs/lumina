import { dayTotals, expectedCash } from '@/lib/sales/day';
import { dayFrom } from '@/lib/services/till';

/**
 * A day worked out by hand (#269). Two sales: $100 with 5% tax by card,
 * tipped $15 on the card; and $40.02 in cash, rounded to $40.00, tipped $5
 * cash and $5 card. Then $20 back in cash.
 */

jest.mock('@/lib/prisma', () => ({ prisma: {} }));

const totals = dayTotals(
  [
    {
      subtotal: 10000,
      cashRounding: 0,
      taxes: [{ name: 'GST', rate: 5, amount: 500 }],
    },
    {
      subtotal: 3811,
      cashRounding: -2,
      taxes: [{ name: 'GST', rate: 5, amount: 191 }],
    },
  ],
  [
    { type: 'PAYMENT', method: 'CARD', amount: 10500, stylist: null },
    { type: 'TIP', method: 'CARD', amount: 1500, stylist: 'Emma' },
    { type: 'PAYMENT', method: 'CASH', amount: 4000, stylist: null },
    { type: 'TIP', method: 'CASH', amount: 500, stylist: 'Mike' },
    { type: 'TIP', method: 'CARD', amount: 500, stylist: 'Mike' },
    { type: 'REFUND', method: 'CASH', amount: 2000, stylist: null },
  ]
);

it('adds up by payment type', () => {
  expect(totals.methods).toEqual([
    { method: 'CASH', sales: 4000, tips: 500, refunds: 2000, total: 2500 },
    { method: 'CARD', sales: 10500, tips: 2000, refunds: 0, total: 12500 },
  ]);
  expect(totals.total).toBe(15000);
});

it('comes to the same from what was sold as from what was paid', () => {
  const tax = totals.taxes.reduce((sum, each) => sum + each.amount, 0);
  expect(totals.taxes).toEqual([{ name: 'GST', rate: 5, amount: 691 }]);
  expect(
    totals.beforeTax + tax + totals.cashRounding + totals.tips - totals.refunds
  ).toBe(totals.total);
});

it('keeps each stylist’s tips, and how much of them was cash', () => {
  expect(totals.tipsByStylist).toEqual([
    { stylist: 'Emma', cash: 0, other: 1500, total: 1500 },
    { stylist: 'Mike', cash: 500, other: 500, total: 1000 },
  ]);
});

it('says what should be in the drawer', () => {
  // 150 float + 40 + 5 tip − 20 back − 20 card tips paid out in cash.
  expect(expectedCash(15000, totals, 2000)).toBe(15500);
  expect(expectedCash(15000, dayTotals([], []), 0)).toBe(15000);
});

it('opens today unless the address names a day that has come', () => {
  const today = '2026-12-27';
  expect(dayFrom('2026-12-20', today)).toBe('2026-12-20');
  for (const odd of [undefined, '2026-12-28', '2026-02-30', 'x', ['a', 'b']]) {
    expect(dayFrom(odd, today)).toBe(today);
  }
});
