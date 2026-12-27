import { awayInWords, datesInWords } from '@/lib/calendar/away-words';
import {
  ALL_DAY,
  type AwayRule,
  awayOn,
  without,
} from '@/lib/calendar/time-away';

/** Time away as a rule over days (#270). 2026-12-09 is a Wednesday. */

const rule = (change: Partial<AwayRule> = {}): AwayRule => ({
  startDate: '2026-12-09',
  endDate: '2026-12-11',
  weekdays: [],
  startTime: null,
  endTime: null,
  ...change,
});
const lunch = rule({
  endDate: null,
  weekdays: [1, 3, 5],
  startTime: '12:00',
  endTime: '12:30',
});

it('covers the first day to the last, and nothing either side', () => {
  expect(awayOn(rule(), '2026-12-08')).toBeNull();
  expect(awayOn(rule(), '2026-12-09')).toEqual(ALL_DAY);
  expect(awayOn(rule(), '2026-12-11')).toEqual(ALL_DAY);
  expect(awayOn(rule(), '2026-12-12')).toBeNull();
});

it('repeats on its weekdays for as long as it isn’t ended', () => {
  const half = { start: 720, end: 750 };
  expect(awayOn(lunch, '2026-12-07')).toBeNull(); // The Monday before.
  expect(awayOn(lunch, '2026-12-10')).toBeNull(); // A Thursday.
  expect(awayOn(lunch, '2026-12-11')).toEqual(half);
  expect(awayOn(lunch, '2028-02-14')).toEqual(half);
});

it('cuts the time out of the hours worked', () => {
  const day = [{ start: 540, end: 1020 }];
  expect(without(day, [{ start: 720, end: 750 }])).toEqual([
    { start: 540, end: 720 },
    { start: 750, end: 1020 },
  ]);
  expect(without(day, [ALL_DAY])).toEqual([]);
  // Before they start, across the start, and touching the end.
  expect(
    without(day, [
      { start: 480, end: 540 },
      { start: 500, end: 600 },
      { start: 1020, end: 1080 },
    ])
  ).toEqual([{ start: 600, end: 1020 }]);
});

it('says when it falls', () => {
  expect(awayInWords(lunch)).toBe('Every Mon, Wed and Fri, 12 PM to 12:30 PM');
  expect(awayInWords(rule({ weekdays: [2], endDate: null }))).toBe('Every Tue');
  expect(awayInWords(rule({ weekdays: [0, 1, 2, 3, 4, 5, 6] }))).toBe(
    'Every day'
  );
  expect(awayInWords(rule())).toBe('Wed, December 9 to Fri, December 11');
  expect(datesInWords('2027-01-01', '2027-01-01')).toBe('Fri, January 1');
});
