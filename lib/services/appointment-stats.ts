import { DateTime } from 'luxon';

/** An instant range, [start, end). */
interface Window {
  start: Date;
  end: Date;
}

/**
 * The windows the appointments page summarises, in the salon's own calendar:
 * today, this week (Sunday to Saturday, as the calendar lays weeks out), and
 * the last 30 days for the no-show rate.
 */
export function statsWindows(
  now: Date,
  timezone: string
): { today: Window; week: Window; last30Days: Window } {
  const local = DateTime.fromJSDate(now).setZone(timezone);
  const startOfDay = local.startOf('day');
  // Luxon weeks start on Monday; step back to the Sunday on or before today.
  const startOfWeek = startOfDay.minus({ days: startOfDay.weekday % 7 });

  return {
    today: {
      start: startOfDay.toJSDate(),
      end: startOfDay.plus({ days: 1 }).toJSDate(),
    },
    week: {
      start: startOfWeek.toJSDate(),
      end: startOfWeek.plus({ weeks: 1 }).toJSDate(),
    },
    last30Days: { start: local.minus({ days: 30 }).toJSDate(), end: now },
  };
}
