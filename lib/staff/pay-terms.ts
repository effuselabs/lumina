/**
 * A stylist's pay terms in one line, as the Staff screen shows them (#124).
 * Each part is said only when it is set, and a part an arrangement needs but
 * nobody entered says so, rather than printing "$null".
 */

export interface PayTerms {
  employmentType: 'COMMISSION' | 'CHAIR_RENTAL' | 'HYBRID';
  commissionRate: number | null;
  chairRentalAmount: number | null;
  chairRentalPeriod: 'DAILY' | 'WEEKLY' | 'MONTHLY' | null;
  baseSalary: number | null;
}

const PERIOD = { DAILY: 'a day', WEEKLY: 'a week', MONTHLY: 'a month' };

function money(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

const set = (value: number | null): value is number =>
  value !== null && Number.isFinite(value);

function commission(terms: PayTerms, currency: string): string {
  const rate = set(terms.commissionRate)
    ? `${Number(terms.commissionRate.toFixed(2))}% commission`
    : 'commission rate not set';
  return set(terms.baseSalary) && terms.baseSalary > 0
    ? `${rate} on ${money(terms.baseSalary, currency)} base`
    : rate;
}

function rental(terms: PayTerms, currency: string): string {
  if (!set(terms.chairRentalAmount)) return 'chair rental not set';
  const period = terms.chairRentalPeriod
    ? ` ${PERIOD[terms.chairRentalPeriod]}`
    : '';
  return `${money(terms.chairRentalAmount, currency)}${period} chair rental`;
}

const sentence = (text: string) => text[0].toUpperCase() + text.slice(1);

export function payTerms(terms: PayTerms, currency: string): string {
  switch (terms.employmentType) {
    case 'COMMISSION':
      return sentence(commission(terms, currency));
    case 'CHAIR_RENTAL':
      return sentence(rental(terms, currency));
    case 'HYBRID':
      return sentence(
        `${commission(terms, currency)}, ${rental(terms, currency)}`
      );
  }
}
