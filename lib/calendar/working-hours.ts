/**
 * When a stylist works on one day, in minutes past midnight on the salon's
 * clock (#160). Pure, so the calendar's shading and the move check agree with
 * each other and with the availability calculator, whose rules this mirrors:
 *
 * - the salon closed that day, or on a holiday: nobody works;
 * - a stylist on approved time off: they don't work;
 * - a date override wins over the weekly pattern, and can say "not working";
 * - no weekly hours at all: not working (the calculator offers no times);
 * - otherwise each weekly period, clipped to the salon's hours.
 */

export interface ClockWindow {
  /** Minutes past the salon's midnight. */
  start: number;
  end: number;
}

export interface SalonDay {
  openTime: string | null;
  closeTime: string | null;
  isClosed: boolean;
}

export interface StylistDay {
  /** The weekly periods for this weekday, as `HH:MM`. */
  weekly: { startTime: string; endTime: string }[];
  /** A date override, if one exists. */
  override?: {
    isAvailable: boolean;
    startTime: string | null;
    endTime: string | null;
  } | null;
  /** On approved time off, or the salon is on holiday. */
  away?: boolean;
}

/** `HH:MM` as minutes past midnight. */
export function clockMinutes(time: string): number {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

/** Minutes past midnight as `HH:MM`. */
export function clockTime(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** The salon's open window that day, or null when it is closed. */
export function salonWindow(
  salon: SalonDay | null | undefined
): ClockWindow | null {
  if (!salon || salon.isClosed || !salon.openTime || !salon.closeTime) {
    return null;
  }
  const window = {
    start: clockMinutes(salon.openTime),
    end: clockMinutes(salon.closeTime),
  };
  return window.end > window.start ? window : null;
}

export function workingWindows(
  salon: SalonDay | null | undefined,
  stylist: StylistDay
): ClockWindow[] {
  const open = salonWindow(salon);
  if (!open || stylist.away) return [];

  const periods = stylist.override
    ? stylist.override.isAvailable &&
      stylist.override.startTime &&
      stylist.override.endTime
      ? [
          {
            startTime: stylist.override.startTime,
            endTime: stylist.override.endTime,
          },
        ]
      : []
    : stylist.weekly;

  return periods
    .map(period => ({
      start: Math.max(open.start, clockMinutes(period.startTime)),
      end: Math.min(open.end, clockMinutes(period.endTime)),
    }))
    .filter(window => window.end > window.start)
    .sort((a, b) => a.start - b.start);
}

/** Whether [start, end) lies wholly inside one of the windows. */
export function withinWindows(
  windows: ClockWindow[],
  start: number,
  end: number
): boolean {
  return windows.some(window => start >= window.start && end <= window.end);
}
