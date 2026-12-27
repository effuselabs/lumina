import type { PayTerms } from '@/lib/staff/pay-terms';

/**
 * A stylist's name, title, role and pay as the Staff forms hold them: typed
 * text until it is read, so "45%" and "$1,200" are fine and a blank says
 * so. The server checks it all again.
 */

export type PayKind = PayTerms['employmentType'];

export interface StylistDraft {
  displayName: string;
  title: string;
  role: 'STAFF' | 'MANAGER';
  pay: PayKind;
  /** Percent of each service they keep. */
  share: string;
  base: string;
  rent: string;
  period: NonNullable<PayTerms['chairRentalPeriod']>;
}

/** What each way of paying asks for. */
export const PAY_KINDS: {
  id: PayKind;
  label: string;
  line: string;
  shares: boolean;
  rents: boolean;
}[] = [
  {
    id: 'COMMISSION',
    label: 'Commission',
    line: 'They keep a share of each service.',
    shares: true,
    rents: false,
  },
  {
    id: 'CHAIR_RENTAL',
    label: 'Chair rental',
    line: 'They pay the salon for the chair and keep what they charge.',
    shares: false,
    rents: true,
  },
  {
    id: 'HYBRID',
    label: 'Chair rental and commission',
    line: 'They pay less for the chair and keep a share of each service.',
    shares: true,
    rents: true,
  },
];

export const payKind = (id: PayKind) =>
  PAY_KINDS.find(kind => kind.id === id) ?? PAY_KINDS[0];

export const newStylist: StylistDraft = {
  displayName: '',
  title: '',
  role: 'STAFF',
  pay: 'COMMISSION',
  share: '50',
  base: '',
  rent: '',
  period: 'WEEKLY',
};

const typed = (value: number | null) => (value === null ? '' : String(value));

export function draftOf(
  details: PayTerms & {
    displayName: string;
    title: string | null;
    role: string;
  }
): StylistDraft {
  return {
    displayName: details.displayName,
    title: details.title ?? '',
    role: details.role === 'MANAGER' ? 'MANAGER' : 'STAFF',
    pay: details.employmentType,
    share: typed(details.commissionRate),
    base: details.baseSalary ? typed(details.baseSalary) : '',
    rent: typed(details.chairRentalAmount),
    period: details.chairRentalPeriod ?? 'WEEKLY',
  };
}

export type DraftField = 'displayName' | 'share' | 'base' | 'rent';
export type DraftProblem = { field: DraftField; message: string };

/** The number typed, however it was dressed up; null for anything else. */
function numberIn(text: string): number | null {
  const plain = text.replace(/[\s,$%]/g, '');
  return /^\d{1,8}(\.\d{0,2})?$|^\.\d{1,2}$/.test(plain) ? Number(plain) : null;
}

export type ReadDraft = {
  displayName: string;
  title: string;
  role: StylistDraft['role'];
} & PayTerms;

/** What to send, or the first thing to put right and how. */
export function readStylist(draft: StylistDraft): ReadDraft | DraftProblem {
  const { shares, rents } = payKind(draft.pay);
  const problem = (field: DraftField, message: string) => ({ field, message });

  if (!draft.displayName.trim()) {
    return problem('displayName', 'Enter a name.');
  }
  const share = numberIn(draft.share);
  if (shares && (share === null || share <= 0 || share > 100)) {
    return problem('share', 'Enter the share they keep, from 1 to 100.');
  }
  const base = draft.base.trim() ? numberIn(draft.base) : 0;
  if (shares && base === null) {
    return problem('base', 'Enter an amount, like 500, or leave it empty.');
  }
  const rent = numberIn(draft.rent);
  if (rents && !rent) {
    return problem('rent', 'Enter what they pay for the chair, like 200.');
  }
  return {
    displayName: draft.displayName.trim(),
    title: draft.title.trim(),
    role: draft.role,
    employmentType: draft.pay,
    commissionRate: shares ? share : null,
    baseSalary: shares && base ? base : null,
    chairRentalAmount: rents ? rent : null,
    chairRentalPeriod: rents ? draft.period : null,
  };
}

/**
 * The terms on $1,000 of services, in one sentence: what the calculation
 * table used to take a screen to say. Null until there is enough to say it.
 */
export function payExample(
  draft: StylistDraft,
  currency: string
): string | null {
  const read = readStylist({ ...draft, displayName: draft.displayName || '-' });
  if ('field' in read) return null;
  const money = (amount: number) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    }).format(amount);
  const kept = read.commissionRate === null ? 1000 : read.commissionRate * 10;
  const on = `On ${money(1000)} of services they keep ${money(kept)}`;
  const per = { DAILY: 'a day', WEEKLY: 'a week', MONTHLY: 'a month' };
  const extra = [
    read.baseSalary !== null && `get ${money(read.baseSalary)} base pay`,
    read.chairRentalAmount !== null &&
      read.chairRentalPeriod !== null &&
      `pay ${money(read.chairRentalAmount)} ${per[read.chairRentalPeriod]} for the chair`,
  ].filter(part => part !== false);
  return extra.length === 0
    ? `${on} and the salon keeps ${money(1000 - kept)}.`
    : `${on}, and ${extra.join(' and ')}.`;
}
