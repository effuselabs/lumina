import { daysWorked, hoursSummary } from '@/lib/staff/week-summary';

const off = { isOpen: false };
const nine = { isOpen: true, openTime: '09:00', closeTime: '17:00' };
const base = {
  sunday: off,
  monday: off,
  tuesday: nine,
  wednesday: nine,
  thursday: nine,
  friday: nine,
  saturday: nine,
};

describe('a stylist’s week at a glance', () => {
  it('marks the days worked, Sunday first', () => {
    expect(daysWorked(base)).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it('says the hours when every day keeps them', () => {
    expect(hoursSummary(base)).toBe('9 AM–5 PM');
    expect(
      hoursSummary({
        ...base,
        tuesday: { isOpen: true, openTime: '10:30', closeTime: '19:00' },
        wednesday: off,
        thursday: off,
        friday: off,
        saturday: off,
      })
    ).toBe('10:30 AM–7 PM');
  });

  it('says they vary when they do', () => {
    expect(
      hoursSummary({
        ...base,
        thursday: { isOpen: true, openTime: '12:00', closeTime: '20:00' },
      })
    ).toBe('Hours vary');
  });

  it('says so when no day is worked', () => {
    expect(
      hoursSummary({
        ...base,
        tuesday: off,
        wednesday: off,
        thursday: off,
        friday: off,
        saturday: off,
      })
    ).toBe('No hours set');
  });
});
