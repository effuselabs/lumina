import {
  draftOf,
  newStylist,
  payExample,
  readStylist,
} from '@/lib/staff/stylist-draft';

const mia = { ...newStylist, displayName: ' Mia ' };

describe('a stylist’s name and pay, as typed (#250)', () => {
  it('reads what was typed, and leaves out what this pay doesn’t have', () => {
    expect(
      readStylist({ ...mia, share: '45 %', base: '$1,200', rent: '80' })
    ).toEqual({
      displayName: 'Mia',
      title: '',
      role: 'STAFF',
      employmentType: 'COMMISSION',
      commissionRate: 45,
      baseSalary: 1200,
      chairRentalAmount: null,
      chairRentalPeriod: null,
    });
    // Rent and a share both: the old edit form wiped the rent (#250).
    expect(
      readStylist({ ...mia, pay: 'HYBRID', share: '70', rent: '99.50' })
    ).toMatchObject({
      commissionRate: 70,
      chairRentalAmount: 99.5,
      chairRentalPeriod: 'WEEKLY',
    });
  });

  it.each([
    [{ displayName: ' ' }, 'displayName'],
    [{ share: '' }, 'share'],
    [{ share: '0' }, 'share'],
    [{ share: '101' }, 'share'],
    [{ base: 'lots' }, 'base'],
    [{ pay: 'CHAIR_RENTAL' as const }, 'rent'],
  ])('says which field to put right: %j', (change, field) => {
    expect(readStylist({ ...mia, ...change })).toMatchObject({
      field,
      message: expect.stringMatching(/^Enter /),
    });
  });

  it('gives back what was saved', () => {
    const saved = {
      displayName: 'Mia',
      title: null,
      role: 'MANAGER',
      employmentType: 'HYBRID' as const,
      commissionRate: 70,
      chairRentalAmount: 250,
      chairRentalPeriod: 'MONTHLY' as const,
      baseSalary: null,
    };
    expect(readStylist(draftOf(saved))).toEqual({ ...saved, title: '' });
  });

  it.each([
    [{}, 'On $1,000 of services they keep $500 and the salon keeps $500.'],
    [
      { share: '42.5', base: '800' },
      'On $1,000 of services they keep $425, and get $800 base pay.',
    ],
    [
      { pay: 'CHAIR_RENTAL' as const, rent: '250' },
      'On $1,000 of services they keep $1,000, and pay $250 a week for the chair.',
    ],
    [{ share: '' }, null],
  ])('says what the terms come to: %j', (change, said) => {
    expect(payExample({ ...newStylist, ...change }, 'CAD')).toBe(said);
  });
});
