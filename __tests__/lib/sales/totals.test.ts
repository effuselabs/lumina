import { saleTotals, splitCents, toCents } from '@/lib/sales/totals';

const GST = { id: 'gst', name: 'GST', rate: 5 };
const PST = { id: 'pst', name: 'PST', rate: 7 };
const QST = { id: 'qst', name: 'QST', rate: 9.975 };

describe('saleTotals', () => {
  it('adds up a sale with no tax', () => {
    expect(saleTotals([{ amount: 6000, taxRateIds: [] }], [GST])).toEqual({
      subtotal: 6000,
      taxes: [],
      taxTotal: 0,
      total: 6000,
    });
  });

  it('charges each tax only on what it applies to', () => {
    // Manitoba: GST on everything, PST on the shampoo and not the haircut.
    const totals = saleTotals(
      [
        { amount: 6000, taxRateIds: ['gst'] },
        { amount: 2499, taxRateIds: ['gst', 'pst'] },
      ],
      [GST, PST]
    );
    expect(totals.taxes).toEqual([
      { ...GST, taxable: 8499, amount: 425 },
      { ...PST, taxable: 2499, amount: 175 },
    ]);
    expect(totals.total).toBe(8499 + 425 + 175);
  });

  it('rounds each tax once, not once per line', () => {
    // 5% of 0.10 is half a cent: three lines rounded apart would make 0.03.
    const line = { amount: 10, taxRateIds: ['gst'] };
    expect(saleTotals([line, line, line], [GST]).taxTotal).toBe(2);
  });

  it('takes a rate with three decimals', () => {
    const totals = saleTotals([{ amount: 10_000, taxRateIds: ['qst'] }], [QST]);
    expect(totals.taxTotal).toBe(998);
  });
});

describe('splitCents', () => {
  it.each([
    [100, [1, 1, 1], [34, 33, 33]],
    [1000, [6000, 3000], [667, 333]],
    [5, [0, 0], [3, 2]],
    [0, [3, 4], [0, 0]],
    [100, [], []],
  ])('splits %p by %p', (cents, weights, shares) => {
    expect(splitCents(cents, weights)).toEqual(shares);
  });

  it('never loses a cent', () => {
    for (let cents = 0; cents < 200; cents++) {
      const shares = splitCents(cents, [7, 11, 13, 1]);
      expect(shares.reduce((sum, share) => sum + share, 0)).toBe(cents);
    }
  });
});

describe('toCents', () => {
  it('survives the prices floating point gets wrong', () => {
    expect(toCents(1.15)).toBe(115);
    expect(toCents(4.35)).toBe(435);
    expect(toCents({ toNumber: () => 19.99 })).toBe(1999);
  });
});
