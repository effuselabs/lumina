'use client';

import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

/** One day of a week being edited; `dayOfWeek` counts from Sunday. */
export interface WeekDay {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

export const DAY_KEYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export const DAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** A salon's week reads from Monday. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

/** The week as the hours routes take it: all seven days, by name. */
export function weekBody(week: WeekDay[]) {
  return Object.fromEntries(
    week.map(day => [
      DAY_KEYS[day.dayOfWeek],
      day.isOpen
        ? { isOpen: true, openTime: day.openTime, closeTime: day.closeTime }
        : { isOpen: false },
    ])
  );
}

/**
 * A week to edit, a row a day: a switch, then the day's start and end. The
 * salon's opening hours and each stylist's own hours both use it, saved by
 * their callers all seven days at once.
 */
export function WeekRows({
  week,
  onChange,
  problemDay = -1,
  words,
}: {
  week: WeekDay[];
  onChange: (dayOfWeek: number, change: Partial<WeekDay>) => void;
  /** A day the server refused, drawn in error. */
  problemDay?: number;
  /** "Open on Monday"/"Monday opens", or "Works on Monday"/"Monday starts". */
  words: { on: string; off: string; start: string; end: string };
}) {
  return (
    <ul className="border-line divide-line divide-y border-y">
      {WEEK_ORDER.map(dayOfWeek => {
        const day = week[dayOfWeek];
        const label = DAY_LABELS[dayOfWeek];
        return (
          <li
            key={dayOfWeek}
            data-day={DAY_KEYS[dayOfWeek]}
            className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 py-2"
          >
            <Switch
              checked={day.isOpen}
              onCheckedChange={isOpen => onChange(dayOfWeek, { isOpen })}
              aria-label={`${words.on} ${label}`}
            />
            <span className="text-ink-strong w-24 text-sm font-medium">
              {label}
            </span>
            {day.isOpen ? (
              <span className="flex items-center gap-2">
                <Input
                  type="time"
                  step={900}
                  required
                  value={day.openTime}
                  onChange={event =>
                    onChange(dayOfWeek, { openTime: event.target.value })
                  }
                  aria-label={`${label} ${words.start}`}
                  error={problemDay === dayOfWeek}
                  className="w-32 tabular-nums"
                />
                <span aria-hidden="true" className="text-ink-muted">
                  to
                </span>
                <Input
                  type="time"
                  step={900}
                  required
                  value={day.closeTime}
                  onChange={event =>
                    onChange(dayOfWeek, { closeTime: event.target.value })
                  }
                  aria-label={`${label} ${words.end}`}
                  error={problemDay === dayOfWeek}
                  className="w-32 tabular-nums"
                />
              </span>
            ) : (
              <span className="text-ink-muted text-sm">{words.off}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
