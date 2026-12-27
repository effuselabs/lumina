import { statsWindows } from '@/lib/services/appointment-stats';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * The appointments page showed 8 appointments today, 42 this week and a 3.2%
 * no-show rate to every salon, with invented trends (#102).
 */
describe('statsWindows', () => {
  const LA = 'America/Los_Angeles';

  it("is the salon's day and Sunday-to-Saturday week, not the server's", () => {
    // Tuesday 6 October, 8 PM in Los Angeles — already Wednesday in UTC.
    const windows = statsWindows(new Date('2026-10-07T03:00:00Z'), LA);

    expect(windows.today).toEqual({
      start: new Date('2026-10-06T07:00:00Z'),
      end: new Date('2026-10-07T07:00:00Z'),
    });
    expect(windows.week).toEqual({
      start: new Date('2026-10-04T07:00:00Z'),
      end: new Date('2026-10-11T07:00:00Z'),
    });
  });

  it('keeps a whole day when the clocks change', () => {
    // Sunday 1 November 2026: Los Angeles falls back, a 25-hour day.
    const windows = statsWindows(new Date('2026-11-01T18:00:00Z'), LA);

    expect(windows.today).toEqual({
      start: new Date('2026-11-01T07:00:00Z'),
      end: new Date('2026-11-02T08:00:00Z'),
    });
    expect(windows.week.start).toEqual(new Date('2026-11-01T07:00:00Z'));
  });
});

describe('dashboard figures come from data', () => {
  it.each([
    'components/dashboard/dashboard-header.tsx',
    'components/dashboard/navigation.ts',
  ])('%s hardcodes no counts, trends or invented people', path => {
    const source = readFileSync(join(process.cwd(), path), 'utf8');

    expect(source).not.toMatch(/const \w*(Count|Appointments|Payments) = \d/);
    expect(source).not.toMatch(/badge: \d/);
    expect(source).not.toMatch(/value=\{\d|value="[\d.]+%"/);
    expect(source).not.toMatch(/from yesterday|from last (week|month)/);
    expect(source).not.toMatch(/Sarah Johnson|Mike Rodriguez|Emma Chen/);
    expect(source).not.toMatch(/will be implemented next/);
  });
});
