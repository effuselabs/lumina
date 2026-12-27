/**
 * What a sale comes to (#267, #268). Everything is in whole cents, so sums
 * are exact, and nothing here reads the database: the server records what
 * these say, and the checkout screen shows the same figures while someone
 * is still choosing.
 */

/** `12.5` or a Prisma `Decimal` to `1250`. */
export const toCents = (amount: number | { toNumber(): number }): number =>
  Math.round((typeof amount === 'number' ? amount : amount.toNumber()) * 100);

export const fromCents = (cents: number): number => cents / 100;

export interface TaxRateRule {
  id: string;
  name: string;
  /** A percentage: 5 is 5%, 9.975 is 9.975%. */
  rate: number;
}

export interface LineToTotal {
  /** Quantity times price, in cents, before tax. */
  amount: number;
  /** The rates charged on it. */
  taxRateIds: string[];
}

interface TaxDue extends TaxRateRule {
  /** What it was worked out on, in cents. */
  taxable: number;
  amount: number;
}

export interface SaleTotals {
  subtotal: number;
  taxes: TaxDue[];
  taxTotal: number;
  total: number;
}

/**
 * Each tax is worked out once, on everything it applies to, and rounded once.
 * Rounding line by line would drift a cent from what the card terminal and
 * the tax return say. Taxes don't compound: no Canadian sales tax does.
 */
export function saleTotals(
  lines: LineToTotal[],
  rates: TaxRateRule[]
): SaleTotals {
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const taxes: TaxDue[] = [];
  for (const { id, name, rate } of rates) {
    const taxed = lines.filter(line => line.taxRateIds.includes(id));
    if (taxed.length === 0) continue;
    const taxable = taxed.reduce((sum, line) => sum + line.amount, 0);
    // Rates have three decimals at most, so this stays in whole numbers
    // until the one rounding.
    const amount = Math.round((taxable * Math.round(rate * 1000)) / 100_000);
    taxes.push({ id, name, rate, taxable, amount });
  }
  const taxTotal = taxes.reduce((sum, tax) => sum + tax.amount, 0);
  return { subtotal, taxes, taxTotal, total: subtotal + taxTotal };
}

/**
 * Split a whole number of cents by weight, losing none: every share is
 * rounded down, then the cents left over go to the largest remainders,
 * earliest first. With nothing to weigh by, it splits evenly.
 */
export function splitCents(cents: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const sum = weights.reduce((total, weight) => total + weight, 0);
  const by = sum > 0 ? weights : weights.map(() => 1);
  const whole = sum > 0 ? sum : weights.length;
  const exact = by.map(weight => (cents * weight) / whole);
  const shares = exact.map(Math.floor);
  const left = cents - shares.reduce((total, share) => total + share, 0);
  exact
    .map((share, index) => ({ index, rest: share - Math.floor(share) }))
    .sort((a, b) => b.rest - a.rest || a.index - b.index)
    .slice(0, left)
    .forEach(({ index }) => shares[index]++);
  return shares;
}
