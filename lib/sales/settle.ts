import type { BusinessRole, PaymentMethod } from '@prisma/client';

/**
 * Settling a sale (#267), in whole cents. The checkout screen shows these
 * figures while someone is still choosing and the server records only what
 * they agree on, so both read them from here.
 */

/** Smallest coin, where it isn't one cent: cash is rounded to it. */
const COINS: Record<string, number> = { CAD: 5, AUD: 5, NZD: 10 };

/** The smallest amount of cash there is, in cents. */
export const smallestCoin = (currency: string): number => COINS[currency] ?? 1;

/** What rounding `cents` to the nearest coin adds, or takes off. */
export function cashRounding(cents: number, currency: string): number {
  const coin = smallestCoin(currency);
  return Math.round(cents / coin) * coin - cents;
}

export interface Payment {
  method: PaymentMethod;
  amount: number;
}

/**
 * How payments meet a total. Card and transfer pay to the cent; whatever is
 * left for cash is rounded to the nearest coin. `left` is still to pay, or
 * too much when negative: a sale is recorded when it is nothing.
 */
export function settle(
  total: number,
  payments: Payment[],
  currency: string
): { rounding: number; left: number } {
  const sum = (cash: boolean) =>
    payments
      .filter(payment => (payment.method === 'CASH') === cash)
      .reduce((all, payment) => all + payment.amount, 0);
  const rest = total - sum(false);
  const rounding =
    rest > 0 && payments.some(payment => payment.method === 'CASH')
      ? cashRounding(rest, currency)
      : 0;
  return { rounding, left: rest + rounding - sum(true) };
}

/**
 * What the last payment comes to: everything the ones before it leave, so
 * nobody has to work it out. Less than nothing means they are already too
 * much.
 */
export function restFor(
  method: PaymentMethod,
  total: number,
  before: Payment[],
  currency: string
): number {
  const paid = (payments: Payment[]) =>
    payments.reduce((sum, payment) => sum + payment.amount, 0);
  if (method !== 'CASH') return total - paid(before);
  return settle(total, [...before, { method, amount: 0 }], currency).left;
}

/** `6550` as "$65.50": a receipt always shows its cents. */
export function formatCents(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
  }).format(cents / 100);
}

/** "65", "65.5" or "$1,065.50" to cents; null for anything else. */
export function parseMoney(text: string): number | null {
  const plain = text.replace(/[\s,$]/g, '');
  if (!/^\d{1,5}(\.\d{0,2})?$|^\.\d{1,2}$/.test(plain)) return null;
  return Math.round(Number(plain) * 100);
}

/**
 * The part of each tax that a refund gives back: its share of what was paid,
 * worked out on everything refunded so far, so the last refund brings each
 * tax to exactly nothing however many there were.
 */
export function refundedShares(
  amounts: number[],
  paid: number,
  before: number,
  refund: number
): number[] {
  if (paid === 0) return amounts.map(() => 0);
  const upTo = (amount: number, refunded: number) =>
    Math.round((amount * refunded) / paid);
  return amounts.map(
    amount => upTo(amount, before + refund) - upTo(amount, before)
  );
}

/**
 * Who may undo a sale. Voiding says it never happened, so it is for the day
 * it was taken, by an owner, a manager or whoever took it, until the till is
 * closed (#269). After that the money is in the day's books, and only a
 * refund, by an owner or manager, gives it back.
 */
export function mayCorrect(
  role: BusinessRole,
  sale: {
    takenByMe: boolean;
    today: boolean;
    /** The day has been closed since it was taken. */
    closed: boolean;
    voided: boolean;
  }
): { void: boolean; refund: boolean } {
  const manages = role !== 'STAFF';
  return {
    void:
      !sale.voided && sale.today && !sale.closed && (manages || sale.takenByMe),
    refund: !sale.voided && manages,
  };
}

/** The ways to pay a salon records, in the order the screen offers them. */
export const PAY_METHODS = [
  'CASH',
  'CARD',
  'BANK_TRANSFER',
  'OTHER',
] as const satisfies readonly PaymentMethod[];

export type PayMethod = (typeof PAY_METHODS)[number];

/** What a payment method is called; an e-transfer is Canada's bank transfer. */
export function methodName(method: PaymentMethod, currency: string): string {
  switch (method) {
    case 'CASH':
      return 'Cash';
    case 'CARD':
      return 'Card';
    case 'DIGITAL_WALLET':
      return 'Phone or watch';
    case 'BANK_TRANSFER':
      return currency === 'CAD' ? 'E-transfer' : 'Bank transfer';
    case 'OTHER':
      return 'Other';
  }
}
