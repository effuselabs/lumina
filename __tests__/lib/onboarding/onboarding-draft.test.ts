import {
  backwardsDay,
  onboardingBody,
  startingDraft,
  stepErrors,
} from '@/lib/onboarding/onboarding-draft';

const winnipeg = { country: 'CA', timezone: 'America/Winnipeg' };

describe('onboarding draft', () => {
  it('starts from the name given at sign-up, open Monday to Saturday', () => {
    const draft = startingDraft('  Northside Cuts ', winnipeg);
    expect(draft.name).toBe('Northside Cuts');
    expect(draft.week.filter(day => day.isOpen).map(d => d.dayOfWeek)).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(draft.ownerTakesAppointments).toBe(true);
  });

  it('needs a name, and checks a phone or email only when given', () => {
    const draft = startingDraft('', winnipeg);
    expect(stepErrors(0, draft)).toEqual({ name: 'Add the salon’s name' });
    expect(
      stepErrors(0, { ...draft, name: 'Northside', phone: '12', email: 'a@' })
    ).toEqual({
      phone: 'That phone number is too short',
      email: 'That email address is missing something',
    });
    expect(stepErrors(0, { ...draft, name: 'Northside' })).toEqual({});
  });

  it('needs the address', () => {
    const errors = stepErrors(1, startingDraft('Northside', winnipeg));
    expect(Object.keys(errors).sort()).toEqual([
      'address',
      'city',
      'state',
      'zipCode',
    ]);
  });

  it('needs an open day, each closing after it opens', () => {
    const draft = startingDraft('Northside', winnipeg);
    const closed = draft.week.map(day => ({ ...day, isOpen: false }));
    expect(stepErrors(2, { ...draft, week: closed }).week).toMatch(/at least/);

    const backwards = draft.week.map(day =>
      day.dayOfWeek === 3 ? { ...day, closeTime: '08:00' } : day
    );
    expect(backwardsDay(backwards)).toBe(3);
    expect(stepErrors(2, { ...draft, week: backwards }).week).toBe(
      'Wednesday closes before it opens'
    );
    expect(stepErrors(2, draft)).toEqual({});
  });

  it('sends the salon in its own money, time zone and week', () => {
    const body = onboardingBody({
      ...startingDraft('Northside', winnipeg),
      address: ' 100 Main St ',
    });
    expect(body).toMatchObject({
      name: 'Northside',
      address: '100 Main St',
      currency: 'CAD',
      timezone: 'America/Winnipeg',
      bookingEnabled: true,
      onlineBooking: true,
      ownerTakesAppointments: true,
    });
    expect(body.operatingHours.sunday).toEqual({ isOpen: false });
    expect(body.operatingHours.saturday).toEqual({
      isOpen: true,
      openTime: '09:00',
      closeTime: '17:00',
    });
  });
});
