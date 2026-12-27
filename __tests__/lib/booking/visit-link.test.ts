/**
 * @jest-environment node
 */
import {
  manageVisit,
  visitFromLink,
  visitPath,
} from '@/lib/booking/visit-link';

/** A client has no account: the link is the whole of the check (#84). */

const VISIT = 'clvisitaaaaaaaaaaaaaaaaaa';
const saved = { ...process.env };
beforeEach(() => {
  process.env.NEXTAUTH_SECRET = 'a-secret-for-this-test';
  process.env.NEXT_PUBLIC_APP_URL = 'https://app.test';
});
afterEach(() => {
  process.env = { ...saved };
});

const signedOf = (id: string) => visitPath(id).replace('/booking/', '');

it('opens the visit it was made for', () => {
  expect(visitFromLink(signedOf(VISIT))).toBe(VISIT);
});

it.each([
  ['the id alone', () => VISIT],
  ['an empty signature', () => `${VISIT}.`],
  ['a signature cut short', () => signedOf(VISIT).slice(0, -1)],
  ['another visit’s signature', () => `other.${signedOf(VISIT).split('.')[1]}`],
  ['a made-up signature', () => `${VISIT}.${'0'.repeat(40)}`],
  ['letters that aren’t one byte each', () => `${VISIT}.${'é'.repeat(40)}`],
  ['more than one signature', () => `${signedOf(VISIT)}.x`],
])('refuses %s', (_, link) => {
  expect(visitFromLink(link())).toBeNull();
});

it('refuses a link signed with another secret', () => {
  const link = signedOf(VISIT);
  process.env.NEXTAUTH_SECRET = 'a-different-secret';
  expect(visitFromLink(link)).toBeNull();
});

describe('what an email offers', () => {
  const visit = { id: VISIT, startTime: new Date('2026-12-09T20:00:00Z') };
  const salon = { timezone: 'America/Los_Angeles', changeNoticeHours: 24 };

  it('is the link, and the salon’s own cut-off in salon time', () => {
    expect(manageVisit(visit, salon, new Date('2026-12-07T00:00:00Z'))).toEqual(
      {
        link: `https://app.test${visitPath(VISIT)}`,
        until: 'Tuesday, December 8, 12:00 PM',
      }
    );
  });

  it('is nothing once it is too late, or when the salon wants to be asked', () => {
    const late = new Date('2026-12-08T20:00:00Z');
    expect(manageVisit(visit, salon, late)).toBeUndefined();
    expect(
      manageVisit(
        visit,
        { ...salon, changeNoticeHours: null },
        new Date('2026-12-01T00:00:00Z')
      )
    ).toBeUndefined();
  });
});
