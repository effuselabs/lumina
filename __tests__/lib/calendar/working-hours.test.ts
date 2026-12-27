import {
  clockTime,
  salonWindow,
  startTimes,
  withinWindows,
  workingWindows,
} from '@/lib/calendar/working-hours';
import { daySpan } from '@/lib/services/calendar-day';

/**
 * The calendar shades the hours a stylist isn't working, and a move outside
 * them is refused (#160). Both read these, so they mirror the availability
 * calculator: a time the sheet would not offer is a time the grid shades.
 */

const open = { openTime: '09:00', closeTime: '18:00', isClosed: false };
const weekly = [{ startTime: '08:00', endTime: '14:00' }];

describe('workingWindows', () => {
  it('clips the weekly hours to the salon’s', () => {
    expect(workingWindows(salonWindow(open), { weekly })).toEqual([
      { start: 9 * 60, end: 14 * 60 },
    ]);
  });

  it('keeps a split shift as two windows, in order', () => {
    expect(
      workingWindows(salonWindow(open), {
        weekly: [
          { startTime: '14:00', endTime: '18:00' },
          { startTime: '09:00', endTime: '12:00' },
        ],
      })
    ).toEqual([
      { start: 540, end: 720 },
      { start: 840, end: 1080 },
    ]);
  });

  it('is empty when the salon is closed, or has no hours that day', () => {
    expect(
      workingWindows(salonWindow({ ...open, isClosed: true }), { weekly })
    ).toEqual([]);
    expect(workingWindows(null, { weekly })).toEqual([]);
  });

  it('is empty with no weekly hours, as the calculator offers no times', () => {
    expect(workingWindows(salonWindow(open), { weekly: [] })).toEqual([]);
  });

  it('lets a date override win, including “not working”', () => {
    expect(
      workingWindows(salonWindow(open), {
        weekly,
        override: { isAvailable: true, startTime: '12:00', endTime: '20:00' },
      })
    ).toEqual([{ start: 720, end: 1080 }]);
    expect(
      workingWindows(salonWindow(open), {
        weekly,
        override: { isAvailable: false, startTime: null, endTime: null },
      })
    ).toEqual([]);
  });

  it('is empty on time off or a holiday', () => {
    expect(workingWindows(salonWindow(open), { weekly, away: true })).toEqual(
      []
    );
  });
});

describe('withinWindows', () => {
  const windows = [
    { start: 540, end: 720 },
    { start: 780, end: 1080 },
  ];
  it('takes a visit wholly inside one window', () => {
    expect(withinWindows(windows, 540, 600)).toBe(true);
    expect(withinWindows(windows, 1020, 1080)).toBe(true);
  });
  it('refuses one that runs over lunch or past closing', () => {
    expect(withinWindows(windows, 690, 750)).toBe(false);
    expect(withinWindows(windows, 1050, 1110)).toBe(false);
  });
});

describe('the grid’s span', () => {
  it('is the salon’s hours on whole hours', () => {
    expect(daySpan(salonWindow(open), [])).toEqual({ start: 540, end: 1080 });
  });

  it('widens to a visit booked outside them', () => {
    expect(
      daySpan(salonWindow(open), [{ start: 7 * 60 + 30, end: 8 * 60 + 15 }])
    ).toEqual({ start: 420, end: 1080 });
  });

  it('shows the visits alone on a closed day that has some', () => {
    expect(daySpan(null, [{ start: 600, end: 660 }])).toEqual({
      start: 600,
      end: 660,
    });
  });

  it('draws a quiet nine to five on a closed, empty day', () => {
    expect(daySpan(null, [])).toEqual({ start: 540, end: 1020 });
  });

  it('writes minutes back as a clock time', () => {
    expect(clockTime(9 * 60 + 5)).toBe('09:05');
  });
});

describe('startTimes', () => {
  it('offers each quarter hour a visit fits in, window by window', () => {
    const windows = [
      { start: 540, end: 600 },
      { start: 640, end: 670 },
    ];
    expect(startTimes(windows, 30)).toEqual([540, 555, 570, 640]);
    expect(startTimes(windows, 90)).toEqual([]);
  });
});
