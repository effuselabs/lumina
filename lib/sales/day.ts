import type { PaymentMethod } from '@prisma/client';
import type { TaxRateRule } from './totals';

/**
 * What a day's sales come to (#269), in whole cents: by how it was paid, by
 * tax, by whose tip, and what that leaves in the cash drawer.
 */

interface SaleOfDay {
  subtotal: number;
  cashRounding: number;
  taxes: (Pick<TaxRateRule, 'name' | 'rate'> & { amount: number })[];
}

interface MoneyMoved {
  type: 'PAYMENT' | 'TIP' | 'REFUND';
  method: PaymentMethod;
  amount: number;
  /** Whose tip it is. */
  stylist: string | null;
}

interface MethodTotal {
  method: PaymentMethod;
  sales: number;
  tips: number;
  refunds: number;
  total: number;
}

export interface DayTotals {
  beforeTax: number;
  taxes: { name: string; rate: number; amount: number }[];
  cashRounding: number;
  refunds: number;
  tips: number;
  /** Everything that came in, less what went back. */
  total: number;
  methods: MethodTotal[];
  tipsByStylist: {
    stylist: string;
    cash: number;
    other: number;
    total: number;
  }[];
}

const ORDER: PaymentMethod[] = [
  'CASH',
  'CARD',
  'DIGITAL_WALLET',
  'BANK_TRANSFER',
  'OTHER',
];

const sum = <T>(items: T[], amount: (item: T) => number): number =>
  items.reduce((all, item) => all + amount(item), 0);

export function dayTotals(sales: SaleOfDay[], moved: MoneyMoved[]): DayTotals {
  const taxes = new Map<string, DayTotals['taxes'][number]>();
  for (const { name, rate, amount } of sales.flatMap(sale => sale.taxes)) {
    // By rate as well, for the day one changes.
    const key = `${name} ${rate}`;
    const tax = taxes.get(key) ?? { name, rate, amount: 0 };
    taxes.set(key, { ...tax, amount: tax.amount + amount });
  }

  const of = (type: MoneyMoved['type'], method?: PaymentMethod) =>
    sum(
      moved.filter(
        row => row.type === type && (!method || row.method === method)
      ),
      row => row.amount
    );
  const methods = ORDER.map(method => {
    const [paid, tips, refunds] = (['PAYMENT', 'TIP', 'REFUND'] as const).map(
      type => of(type, method)
    );
    return {
      method,
      sales: paid,
      tips,
      refunds,
      total: paid + tips - refunds,
    };
  }).filter(row => row.sales || row.tips || row.refunds);

  const tips = moved.filter(row => row.type === 'TIP');
  const stylists = [...new Set(tips.map(row => row.stylist ?? 'Not given'))];

  return {
    beforeTax: sum(sales, sale => sale.subtotal),
    taxes: [...taxes.values()],
    cashRounding: sum(sales, sale => sale.cashRounding),
    refunds: of('REFUND'),
    tips: of('TIP'),
    total: sum(methods, row => row.total),
    methods,
    tipsByStylist: stylists
      .map(stylist => {
        const theirs = tips.filter(
          row => (row.stylist ?? 'Not given') === stylist
        );
        const total = sum(theirs, row => row.amount);
        const cash = sum(
          theirs.filter(row => row.method === 'CASH'),
          row => row.amount
        );
        return { stylist, cash, other: total - cash, total };
      })
      .sort((a, b) => a.stylist.localeCompare(b.stylist)),
  };
}

/** What should be in the drawer: tips paid in cash went into it too. */
export function expectedCash(
  openingFloat: number,
  totals: Pick<DayTotals, 'methods'>,
  paidOut: number
): number {
  const cash = totals.methods.find(row => row.method === 'CASH')?.total ?? 0;
  return openingFloat + cash - paidOut;
}
