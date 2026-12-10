import {
  byLetter,
  displayPhone,
  letterOf,
  shortDate,
  visitWhen,
  visitsLine,
} from '@/lib/clients/client-lines';

const TZ = 'America/Toronto';
const now = new Date('2026-12-10T18:00:00Z');

describe('displayPhone', () => {
  it('writes a North American number the way it is said', () => {
    expect(displayPhone('+12045550199')).toBe('(204) 555-0199');
  });

  it('leaves anything else as stored', () => {
    expect(displayPhone('+447700900123')).toBe('+447700900123');
    expect(displayPhone('555-0199')).toBe('555-0199');
  });
});

describe('dates at the salon', () => {
  it('drops the year when it is this year', () => {
    expect(shortDate('2026-11-20T18:00:00Z', TZ, now)).toBe('Nov 20');
    expect(shortDate('2024-03-02T18:00:00Z', TZ, now)).toBe('Mar 2, 2024');
  });

  it('reads the salon’s clock, not the server’s', () => {
    // 03:00 UTC on the 21st is still the 20th in Toronto.
    expect(shortDate('2026-11-21T03:00:00Z', TZ, now)).toBe('Nov 20');
    expect(visitWhen('2026-12-12T19:30:00Z', TZ)).toBe('Sat, Dec 12, 2:30 PM');
  });
});

describe('visitsLine', () => {
  const last = { at: '2026-11-20T18:00:00Z', stylist: 'Emma' };

  it('says how often and when last', () => {
    expect(visitsLine({ visits: 4, lastVisit: last }, TZ, now)).toBe(
      '4 visits, last Nov 20 with Emma'
    );
    expect(visitsLine({ visits: 1, lastVisit: last }, TZ, now)).toBe(
      '1 visit, Nov 20 with Emma'
    );
  });

  it('says plainly when they haven’t been in', () => {
    expect(visitsLine({ visits: 0, lastVisit: null }, TZ, now)).toBe(
      'No visits yet'
    );
  });
});

describe('letters', () => {
  it('files accents with their letter and the rest under #', () => {
    expect(letterOf('émile')).toBe('E');
    expect(letterOf('  ana')).toBe('A');
    expect(letterOf('1st client')).toBe('#');
    expect(letterOf('')).toBe('#');
  });

  it('cuts rows into runs, keeping their order', () => {
    const groups = byLetter([
      { firstName: 'Ana' },
      { firstName: 'Amber' },
      { firstName: 'Bea' },
      { firstName: 'Émile' },
    ]);
    expect(groups.map(group => [group.letter, group.rows.length])).toEqual([
      ['A', 2],
      ['B', 1],
      ['E', 1],
    ]);
  });
});
