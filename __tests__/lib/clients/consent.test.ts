import { consentChange } from '@/lib/clients/consent';

/** Agreeing to offers is kept with when and where (#281). */

const NOW = new Date('2026-12-07T15:00:00Z');

it('dates a new yes, and says where it was given', () => {
  expect(
    consentChange(
      { emailMarketing: true, smsMarketing: false },
      null,
      'ONLINE_BOOKING',
      NOW
    )
  ).toEqual({
    emailMarketing: true,
    emailConsentAt: NOW,
    emailConsentFrom: 'ONLINE_BOOKING',
  });
});

it('keeps the date of a yes already on file', () => {
  expect(
    consentChange(
      { emailMarketing: true, smsMarketing: true },
      { emailMarketing: true, smsMarketing: false },
      'SALON',
      NOW
    )
  ).toEqual({
    smsMarketing: true,
    smsConsentAt: NOW,
    smsConsentFrom: 'SALON',
  });
});

it('clears the record when they say no', () => {
  expect(
    consentChange(
      { emailMarketing: false },
      { emailMarketing: true, smsMarketing: true },
      'EMAIL_LINK',
      NOW
    )
  ).toEqual({
    emailMarketing: false,
    emailConsentAt: null,
    emailConsentFrom: null,
  });
});

it('leaves alone what wasn’t asked', () => {
  expect(consentChange({}, null, 'SALON', NOW)).toEqual({});
});
