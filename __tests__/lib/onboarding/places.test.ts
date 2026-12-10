import {
  COUNTRIES,
  ZONE_IDS,
  countryOf,
  placeFromZone,
} from '@/lib/onboarding/places';

const JANUARY = new Date('2027-01-15T12:00:00Z');

describe('placeFromZone', () => {
  it('starts an owner in Winnipeg on Canada and Central time', () => {
    expect(placeFromZone('America/Winnipeg', JANUARY)).toEqual({
      country: 'CA',
      timezone: 'America/Winnipeg',
    });
  });

  it('maps a zone the list leaves out to one keeping the same time', () => {
    expect(placeFromZone('America/Detroit', JANUARY)).toEqual({
      country: 'US',
      timezone: 'America/New_York',
    });
    expect(placeFromZone('Australia/Melbourne', JANUARY)).toEqual({
      country: 'AU',
      timezone: 'Australia/Sydney',
    });
  });

  it('falls back to New York for an unknown or missing zone', () => {
    const fallback = { country: 'US', timezone: 'America/New_York' };
    expect(placeFromZone(undefined, JANUARY)).toEqual(fallback);
    expect(placeFromZone('Asia/Tokyo', JANUARY)).toEqual(fallback);
    expect(placeFromZone('Not/AZone', JANUARY)).toEqual(fallback);
  });
});

describe('the countries', () => {
  it('price each country in its own money', () => {
    expect(countryOf('CA').currency).toBe('CAD');
    expect(countryOf('GB').currency).toBe('GBP');
    expect(countryOf('nowhere').code).toBe('US');
  });

  it('offer only zones Intl knows', () => {
    for (const id of ZONE_IDS) {
      expect(() =>
        new Intl.DateTimeFormat('en', { timeZone: id }).format()
      ).not.toThrow();
    }
    expect(ZONE_IDS.size).toBe(
      COUNTRIES.reduce((sum, country) => sum + country.zones.length, 0)
    );
  });
});
