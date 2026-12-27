import { type ClockWindow, clockMinutes } from './working-hours';

/**
 * A stylist's time away (#270), as a rule over days: a stretch of dates, on
 * some weekdays or all of them, for the whole day or between two times. Pure,
 * so the form, the calendar and the server read a rule the same way.
 */

export const AWAY_KINDS = ['BREAK', 'BLOCKED', 'DAY_OFF', 'SICK'] as const;
export type AwayKind = (typeof AWAY_KINDS)[number];

export const AWAY_NAMES: Record<AwayKind, string> = {
  BREAK: 'Break',
  BLOCKED: 'Blocked',
  DAY_OFF: 'Day off',
  SICK: 'Sick day',
};

export interface AwayRule {
  /** `YYYY-MM-DD`. */
  startDate: string;
  /** Null when it repeats until someone ends it. */
  endDate: string | null;
  /** 0 = Sunday; empty for every day in between. */
  weekdays: number[];
  /** `HH:MM`; both null for all day. */
  startTime: string | null;
  endTime: string | null;
}

export const ALL_DAY: ClockWindow = { start: 0, end: 24 * 60 };

/** 0 = Sunday, for a `YYYY-MM-DD` day. */
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** When the rule takes them away on one day, or null when it doesn't. */
export function awayOn(rule: AwayRule, date: string): ClockWindow | null {
  if (date < rule.startDate || (rule.endDate && date > rule.endDate)) {
    return null;
  }
  if (rule.weekdays.length > 0 && !rule.weekdays.includes(weekdayOf(date))) {
    return null;
  }
  return rule.startTime && rule.endTime
    ? { start: clockMinutes(rule.startTime), end: clockMinutes(rule.endTime) }
    : ALL_DAY;
}

/** The windows with these stretches cut out of them. */
export function without(
  windows: ClockWindow[],
  away: ClockWindow[]
): ClockWindow[] {
  return away.reduce(
    (left, gap) =>
      left.flatMap(window =>
        gap.end <= window.start || gap.start >= window.end
          ? [window]
          : [
              { start: window.start, end: gap.start },
              { start: gap.end, end: window.end },
            ].filter(part => part.end > part.start)
      ),
    windows
  );
}
