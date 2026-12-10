import { type PayTerms, payTerms } from '@/lib/staff/pay-terms';

const none: PayTerms = {
  employmentType: 'COMMISSION',
  commissionRate: null,
  chairRentalAmount: null,
  chairRentalPeriod: null,
  baseSalary: null,
};

describe('payTerms (#124)', () => {
  it.each<[string, Partial<PayTerms>, string]>([
    ['commission', { commissionRate: 45 }, '45% commission'],
    [
      'commission on a base',
      { commissionRate: 40, baseSalary: 1200 },
      '40% commission on $1,200 base',
    ],
    [
      'chair rental',
      {
        employmentType: 'CHAIR_RENTAL',
        chairRentalAmount: 250,
        chairRentalPeriod: 'WEEKLY',
      },
      '$250 a week chair rental',
    ],
    [
      'hybrid',
      {
        employmentType: 'HYBRID',
        commissionRate: 46,
        chairRentalAmount: 99.5,
        chairRentalPeriod: 'MONTHLY',
      },
      '46% commission, $99.50 a month chair rental',
    ],
    [
      'hybrid with no rental amount',
      { employmentType: 'HYBRID', commissionRate: 46 },
      '46% commission, chair rental not set',
    ],
    ['commission with no rate', {}, 'Commission rate not set'],
    [
      'chair rental with no amount',
      { employmentType: 'CHAIR_RENTAL' },
      'Chair rental not set',
    ],
  ])('%s', (_, terms, expected) => {
    const line = payTerms({ ...none, ...terms }, 'USD');
    expect(line).toBe(expected);
    expect(line).not.toMatch(/null|undefined|NaN/);
  });

  it('writes the salon’s own currency', () => {
    expect(
      payTerms(
        {
          ...none,
          employmentType: 'CHAIR_RENTAL',
          chairRentalAmount: 300,
          chairRentalPeriod: 'WEEKLY',
        },
        'CAD'
      )
    ).toBe('CA$300 a week chair rental');
  });
});
