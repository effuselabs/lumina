/**
 * The countries a salon can be set up in, with what the address form calls
 * their parts, the money their prices are in, and the time zones a salon
 * there could keep. A salon's time zone decides every time it shows and every
 * slot it offers, so onboarding asks for it instead of assuming New York.
 */

interface Zone {
  id: string;
  label: string;
}

export interface Country {
  code: 'CA' | 'US' | 'GB' | 'AU';
  name: string;
  regionLabel: string;
  postalLabel: string;
  currency: string;
  zones: Zone[];
}

export const COUNTRIES: Country[] = [
  {
    code: 'CA',
    name: 'Canada',
    regionLabel: 'Province',
    postalLabel: 'Postal code',
    currency: 'CAD',
    zones: [
      { id: 'America/Vancouver', label: 'Pacific (Vancouver)' },
      { id: 'America/Edmonton', label: 'Mountain (Edmonton, Calgary)' },
      { id: 'America/Regina', label: 'Saskatchewan (Regina)' },
      { id: 'America/Winnipeg', label: 'Central (Winnipeg)' },
      { id: 'America/Toronto', label: 'Eastern (Toronto, Ottawa)' },
      { id: 'America/Halifax', label: 'Atlantic (Halifax)' },
      { id: 'America/St_Johns', label: 'Newfoundland (St. John’s)' },
    ],
  },
  {
    code: 'US',
    name: 'United States',
    regionLabel: 'State',
    postalLabel: 'ZIP code',
    currency: 'USD',
    zones: [
      { id: 'America/New_York', label: 'Eastern (New York)' },
      { id: 'America/Chicago', label: 'Central (Chicago)' },
      { id: 'America/Denver', label: 'Mountain (Denver)' },
      { id: 'America/Phoenix', label: 'Arizona (Phoenix)' },
      { id: 'America/Los_Angeles', label: 'Pacific (Los Angeles)' },
      { id: 'America/Anchorage', label: 'Alaska (Anchorage)' },
      { id: 'Pacific/Honolulu', label: 'Hawaii (Honolulu)' },
    ],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    regionLabel: 'County',
    postalLabel: 'Postcode',
    currency: 'GBP',
    zones: [{ id: 'Europe/London', label: 'UK time (London)' }],
  },
  {
    code: 'AU',
    name: 'Australia',
    regionLabel: 'State',
    postalLabel: 'Postcode',
    currency: 'AUD',
    zones: [
      { id: 'Australia/Perth', label: 'Western (Perth)' },
      { id: 'Australia/Darwin', label: 'Northern Territory (Darwin)' },
      { id: 'Australia/Adelaide', label: 'South Australia (Adelaide)' },
      { id: 'Australia/Brisbane', label: 'Queensland (Brisbane)' },
      { id: 'Australia/Sydney', label: 'Eastern (Sydney, Melbourne)' },
      { id: 'Australia/Hobart', label: 'Tasmania (Hobart)' },
    ],
  },
];

/** Every zone onboarding offers; the API refuses any other. */
export const ZONE_IDS: ReadonlySet<string> = new Set(
  COUNTRIES.flatMap(country => country.zones.map(zone => zone.id))
);

export function countryOf(code: string): Country {
  return COUNTRIES.find(country => country.code === code) ?? COUNTRIES[1];
}

/**
 * Where the browser says it is, as a country and one of its zones: an owner
 * setting up in Winnipeg starts on Canada and Central time. A zone the list
 * doesn't name (Detroit, Montreal) falls back to the zone that keeps the
 * same time today in the same part of the world, or to New York.
 */
export function placeFromZone(
  browserZone: string | undefined,
  now: Date = new Date()
): { country: Country['code']; timezone: string } {
  if (browserZone) {
    const exact = COUNTRIES.find(country =>
      country.zones.some(zone => zone.id === browserZone)
    );
    if (exact) return { country: exact.code, timezone: browserZone };

    const offset = offsetMinutes(browserZone, now);
    if (offset !== null) {
      const area = browserZone.split('/')[0];
      // Most of America/* that the list leaves out is in the United States
      // (Detroit, Indiana, Boise), so it is asked first.
      const byLikelihood = [...COUNTRIES].sort(
        (a, b) => Number(b.code === 'US') - Number(a.code === 'US')
      );
      for (const country of byLikelihood) {
        const zone = country.zones.find(
          candidate =>
            candidate.id.split('/')[0] === area &&
            offsetMinutes(candidate.id, now) === offset
        );
        if (zone) return { country: country.code, timezone: zone.id };
      }
    }
  }
  return { country: 'US', timezone: 'America/New_York' };
}

/** A zone's distance from UTC at a moment, or null for a zone Intl lacks. */
function offsetMinutes(timeZone: string, at: Date): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(at);
    const part = (type: string) =>
      Number(parts.find(piece => piece.type === type)?.value);
    const local = Date.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute')
    );
    return Math.round((local - at.getTime()) / 60_000);
  } catch {
    return null;
  }
}
