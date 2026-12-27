import {
  cashRounding,
  mayCorrect,
  methodName,
  parseMoney,
  refundedShares,
  restFor,
  settle,
} from '@/lib/sales/settle';

/** Settling a sale (#267): what the screen shows is what the server takes. */

describe('cash is rounded to the coins there are', () => {
  it.each([
    [1002, 'CAD', -2],
    [1003, 'CAD', 2],
    [1000, 'CAD', 0],
    [1007, 'NZD', 3],
    [1003, 'USD', 0],
  ])('%i in %s by %i', (cents, currency, by) => {
    expect(cashRounding(cents, currency) + 0).toBe(by);
  });
});

describe('settling', () => {
  it('takes a card to the cent and cash to the coin', () => {
    expect(settle(6783, [{ method: 'CARD', amount: 6783 }], 'CAD')).toEqual({
      rounding: 0,
      left: 0,
    });
    expect(settle(6783, [{ method: 'CASH', amount: 6785 }], 'CAD')).toEqual({
      rounding: 2,
      left: 0,
    });
    expect(settle(6783, [{ method: 'CASH', amount: 6783 }], 'CAD').left).toBe(
      2
    );
  });

  it('says how much is missing, and how much is too much', () => {
    expect(settle(5000, [], 'CAD').left).toBe(5000);
    expect(settle(5000, [{ method: 'CARD', amount: 6000 }], 'CAD').left).toBe(
      -1000
    );
  });

  it('needs no payment for a sale that comes to nothing', () => {
    expect(settle(0, [], 'CAD')).toEqual({ rounding: 0, left: 0 });
  });

  it('always settles when the last payment takes the rest', () => {
    const methods = ['CASH', 'CARD', 'BANK_TRANSFER'] as const;
    for (const total of [1, 2, 3, 999, 6783, 12001]) {
      for (const first of methods) {
        for (const last of methods) {
          const typed = Math.min(total, 500);
          // What the screen does with a typed cash amount.
          const amount =
            first === 'CASH' ? typed + cashRounding(typed, 'CAD') : typed;
          const before = [{ method: first, amount }];
          const rest = restFor(last, total, before, 'CAD');
          if (rest < 0) continue;
          expect(
            settle(total, [...before, { method: last, amount: rest }], 'CAD')
              .left
          ).toBe(0);
        }
      }
    }
  });
});

describe('a refund gives back its share of each tax', () => {
  it('ends at exactly the tax charged, however it is split', () => {
    const taxes = [325, 455];
    const paid = 7280;
    const given = [0, 0];
    let before = 0;
    for (const refund of [1000, 333, 2777, 3170]) {
      refundedShares(taxes, paid, before, refund).forEach(
        (share, index) => (given[index] += share)
      );
      before += refund;
    }
    expect(before).toBe(paid);
    expect(given).toEqual(taxes);
  });

  it('gives nothing back from a sale that cost nothing', () => {
    expect(refundedShares([0], 0, 0, 0)).toEqual([0]);
  });
});

describe('who may put a sale right', () => {
  const mine = { takenByMe: true, today: true, closed: false, voided: false };

  it('lets a stylist void their own sale the same day, and no other', () => {
    expect(mayCorrect('STAFF', mine)).toEqual({ void: true, refund: false });
    expect(mayCorrect('STAFF', { ...mine, takenByMe: false }).void).toBe(false);
    expect(mayCorrect('STAFF', { ...mine, today: false }).void).toBe(false);
  });

  it('lets an owner or manager void today’s and refund any', () => {
    for (const role of ['OWNER', 'MANAGER'] as const) {
      const others = { ...mine, takenByMe: false };
      expect(mayCorrect(role, others)).toEqual({ void: true, refund: true });
      expect(mayCorrect(role, { ...others, today: false })).toEqual({
        void: false,
        refund: true,
      });
    }
  });

  it('refunds rather than voids once the till is closed', () => {
    expect(mayCorrect('OWNER', { ...mine, closed: true })).toEqual({
      void: false,
      refund: true,
    });
  });

  it('leaves a voided sale alone', () => {
    expect(mayCorrect('OWNER', { ...mine, voided: true })).toEqual({
      void: false,
      refund: false,
    });
  });
});

describe('what someone types as money', () => {
  it.each([
    ['65', 6500],
    ['65.5', 6550],
    ['$1,065.50', 106550],
    ['.75', 75],
    ['19.99', 1999],
  ])('%s', (text, cents) => expect(parseMoney(text)).toBe(cents));

  it.each(['', 'abc', '-5', '1.234', '.', '1234567'])('refuses "%s"', text =>
    expect(parseMoney(text)).toBeNull()
  );
});

it('calls a transfer what Canadians call it', () => {
  expect(methodName('BANK_TRANSFER', 'CAD')).toBe('E-transfer');
  expect(methodName('BANK_TRANSFER', 'GBP')).toBe('Bank transfer');
});
