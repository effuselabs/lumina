import { clockLabel } from '@/lib/calendar/day-layout';
import type { WeeklyHours } from '@/lib/services/business-hours';

/**
 * A stylist's week at a glance, for the Staff list (#164): which days, in
 * Sunday-first order, and their hours in a few words.
 */

const KEYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

const minutes = (time: string) => {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
};

/** Which days are worked, Sunday first: seven booleans. */
export function daysWorked(week: WeeklyHours): boolean[] {
  return KEYS.map(key => Boolean(week[key]?.isOpen));
}

/**
 * "9 AM–5 PM" when every working day keeps the same hours, "Hours vary"
 * when they don't, and "No hours set" when no day is worked.
 */
export function hoursSummary(week: WeeklyHours): string {
  const windows = KEYS.flatMap(key => {
    const day = week[key];
    return day?.isOpen && day.openTime && day.closeTime
      ? [`${day.openTime}-${day.closeTime}`]
      : [];
  });
  if (windows.length === 0) return 'No hours set';
  if (new Set(windows).size > 1) return 'Hours vary';
  const [start, end] = windows[0].split('-');
  return `${clockLabel(minutes(start))}–${clockLabel(minutes(end))}`;
}

/** A day to edit, Sunday first. A day off starts from 9 to 5 if switched on. */
export interface EditableDay {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

export function editableWeek(week: WeeklyHours): EditableDay[] {
  return KEYS.map((key, dayOfWeek) => {
    const day = week[key];
    return {
      dayOfWeek,
      isOpen: Boolean(day?.isOpen),
      openTime: day?.openTime ?? '09:00',
      closeTime: day?.closeTime ?? '17:00',
    };
  });
}
