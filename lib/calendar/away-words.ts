import { dayLabels } from '@/lib/booking/booking-days';
import { clockLabel } from './day-layout';
import type { AwayRule } from './time-away';
import { clockMinutes } from './working-hours';

/** Sunday first, as weekdays are numbered. */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Fri, January 1", or "Fri, January 1 to Mon, January 4". */
export function datesInWords(from: string, until: string): string {
  const short = (date: string) => {
    const { weekday, full } = dayLabels(date);
    return `${weekday}, ${full.split(', ').at(-1)}`;
  };
  return from === until ? short(from) : `${short(from)} to ${short(until)}`;
}

/** "12:00 PM to 12:30 PM". */
export const timesInWords = (start: string, end: string) =>
  `${clockLabel(clockMinutes(start))} to ${clockLabel(clockMinutes(end))}`;

/** When a time away falls: "Every Mon, Tue and Wed, 12:00 PM to 12:30 PM". */
export function awayInWords(rule: AwayRule): string {
  const names = [1, 2, 3, 4, 5, 6, 0]
    .filter(day => rule.weekdays.includes(day))
    .map(day => DAYS[day]);
  const days =
    names.length === 0
      ? datesInWords(rule.startDate, rule.endDate ?? rule.startDate)
      : names.length === 7
        ? 'Every day'
        : `Every ${
            names.length === 1
              ? names[0]
              : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
          }`;
  return rule.startTime && rule.endTime
    ? `${days}, ${timesInWords(rule.startTime, rule.endTime)}`
    : days;
}
