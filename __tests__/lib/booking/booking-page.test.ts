/**
 * @jest-environment node
 */
import { bookingDays, dayLabels, salonToday } from '@/lib/booking/booking-days';
import {
  formatDay,
  formatDuration,
  formatMoney,
  formatTime,
  formatTimeRange,
  partOfDay,
} from '@/lib/booking/booking-format';
import { calendarFile } from '@/lib/booking/calendar-file';
import { checkDetails } from '@/lib/booking/client-details';

const LA = 'America/Los_Angeles';

describe('the days a client can pick', () => {
  it('starts from the salon’s today, not the visitor’s', () => {
    // 06:30 on the 10th in Sydney is still the 9th in Los Angeles.
    const now = new Date('2026-12-09T19:30:00Z');
    expect(salonToday(LA, now)).toBe('2026-12-09');
    expect(salonToday('Australia/Sydney', now)).toBe('2026-12-10');
  });

  it('runs on across months and years with the right weekdays', () => {
    const days = bookingDays('2026-12-30', 4);
    expect(days).toEqual([
      { date: '2026-12-30', weekday: 3 },
      { date: '2026-12-31', weekday: 4 },
      { date: '2027-01-01', weekday: 5 },
      { date: '2027-01-02', weekday: 6 },
    ]);
  });

  it('crosses a DST change without skipping or repeating a day', () => {
    const days = bookingDays('2026-03-07', 3).map(day => day.date);
    expect(days).toEqual(['2026-03-07', '2026-03-08', '2026-03-09']);
  });

  it('labels a day the same wherever the visitor is', () => {
    expect(dayLabels('2026-12-10')).toEqual({
      weekday: 'Thu',
      day: 10,
      month: 'December 2026',
      full: 'Thursday, December 10',
    });
  });
});

describe('how the page writes things', () => {
  it('writes prices without cents they do not have', () => {
    expect(formatMoney(65, 'USD')).toBe('$65');
    expect(formatMoney(65.5, 'USD')).toBe('$65.50');
    expect(formatMoney(40, 'CAD')).toBe('$40');
  });

  it('writes lengths of time as a price list does', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1 hr');
    expect(formatDuration(150)).toBe('2 hr 30 min');
  });

  it('writes times and days at the salon', () => {
    const start = new Date('2026-12-10T22:30:00Z');
    const end = new Date('2026-12-10T23:15:00Z');
    expect(formatTime(start, LA)).toBe('2:30 PM');
    expect(formatDay(start, LA)).toBe('Thursday, December 10');
    expect(formatTimeRange(start, end, LA)).toBe('2:30 – 3:15 PM');
    expect(
      formatTimeRange(
        new Date('2026-12-10T19:30:00Z'),
        new Date('2026-12-10T20:15:00Z'),
        LA
      )
    ).toBe('11:30 AM – 12:15 PM');
  });

  it('sorts a time into the salon’s morning, afternoon or evening', () => {
    expect(partOfDay(new Date('2026-12-10T19:59:00Z'), LA)).toBe('Morning');
    expect(partOfDay(new Date('2026-12-10T20:00:00Z'), LA)).toBe('Afternoon');
    expect(partOfDay(new Date('2026-12-11T01:00:00Z'), LA)).toBe('Evening');
  });
});

describe('the calendar file', () => {
  it('is one event in UTC, with its text escaped', () => {
    const file = calendarFile(
      {
        uid: 'abc@lumina',
        start: new Date('2026-12-10T22:30:00Z'),
        end: new Date('2026-12-10T23:15:00Z'),
        title: 'Balayage, Toner; at Lumina',
        location: '123 Beauty Street\nSan Francisco',
      },
      new Date('2026-12-01T00:00:00Z')
    );
    const lines = file.split('\r\n');
    expect(lines).toContain('DTSTART:20261210T223000Z');
    expect(lines).toContain('DTEND:20261210T231500Z');
    expect(lines).toContain('DTSTAMP:20261201T000000Z');
    expect(lines).toContain(String.raw`SUMMARY:Balayage\, Toner\; at Lumina`);
    expect(lines).toContain(
      String.raw`LOCATION:123 Beauty Street\nSan Francisco`
    );
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines.at(-2)).toBe('END:VCALENDAR');
  });
});

describe('the client’s details', () => {
  const valid = {
    firstName: 'José',
    lastName: 'Côté-Zoë',
    email: 'jose@example.com',
    phone: '(204) 555-0123',
  };

  it('accepts names and numbers as people write them', () => {
    expect(checkDetails(valid)).toEqual({});
  });

  it('names each field to fix', () => {
    expect(
      Object.keys(
        checkDetails({
          firstName: ' ',
          lastName: '',
          email: 'jose@',
          phone: '555-0123',
        })
      ).sort()
    ).toEqual(['email', 'firstName', 'lastName', 'phone']);
  });
});
