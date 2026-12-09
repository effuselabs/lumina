'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { SalonSettings } from '@/lib/services/business-settings';
import { saveSalonHours } from '@/lib/settings/settings-client';
import { useState } from 'react';
import { SaveStatus, Section, useSave } from './section';

type Day = SalonSettings['hours'][number];

/** `BusinessHours.dayOfWeek` counts from Sunday; a salon's week reads from Monday. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
const LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** "Sunday", "Sunday and Monday", "Sunday, Monday and Tuesday". */
function listOf(days: number[]): string {
  const names = days.map(day => `${LABELS[day]}s`);
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The salon's week, saved to the `BusinessHours` rows that availability,
 * the calendar and `/book` all read. Saved together, with one button, since
 * a week is usually changed a few days at a time.
 */
export function HoursSection({
  businessId,
  initial,
  staffedDays,
}: {
  businessId: string;
  initial: Day[];
  staffedDays: number[];
}) {
  const [week, setWeek] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const { state, run } = useSave();
  const changed = JSON.stringify(week) !== JSON.stringify(saved);

  const update = (dayOfWeek: number, change: Partial<Day>) =>
    setWeek(current =>
      current.map(day =>
        day.dayOfWeek === dayOfWeek ? { ...day, ...change } : day
      )
    );

  const save = async () => {
    const body = Object.fromEntries(
      week.map(day => [
        NAMES[day.dayOfWeek],
        day.isOpen
          ? { isOpen: true, openTime: day.openTime, closeTime: day.closeTime }
          : { isOpen: false },
      ])
    );
    const snapshot = week;
    if (await run(() => saveSalonHours(businessId, body))) setSaved(snapshot);
  };

  const unstaffed = week
    .filter(day => day.isOpen && !staffedDays.includes(day.dayOfWeek))
    .map(day => day.dayOfWeek);
  const problemDay =
    state.kind === 'failed' && state.day
      ? NAMES.indexOf(state.day as never)
      : -1;

  return (
    <Section
      title="Opening hours"
      description="When clients can book online. Each stylist’s own hours still apply within them."
      aside={<SaveStatus state={state} />}
    >
      <ul className="border-line divide-line divide-y border-y">
        {WEEK.map(dayOfWeek => {
          const day = week[dayOfWeek];
          const label = LABELS[dayOfWeek];
          return (
            <li
              key={dayOfWeek}
              data-day={NAMES[dayOfWeek]}
              className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 py-2"
            >
              <Switch
                checked={day.isOpen}
                onCheckedChange={isOpen => update(dayOfWeek, { isOpen })}
                aria-label={`Open on ${label}`}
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
                      update(dayOfWeek, { openTime: event.target.value })
                    }
                    aria-label={`${label} opens`}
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
                      update(dayOfWeek, { closeTime: event.target.value })
                    }
                    aria-label={`${label} closes`}
                    error={problemDay === dayOfWeek}
                    className="w-32 tabular-nums"
                  />
                </span>
              ) : (
                <span className="text-ink-muted text-sm">Closed</span>
              )}
            </li>
          );
        })}
      </ul>

      {unstaffed.length > 0 && (
        <p data-unstaffed className="text-ink-soft mt-4 max-w-prose text-sm">
          No stylist works on {listOf(unstaffed)}, so clients will see the salon
          open with no times to book.
        </p>
      )}

      <div className="mt-5 flex items-center gap-3">
        <Button onClick={save} disabled={!changed || state.kind === 'saving'}>
          Save hours
        </Button>
        {changed && (
          <button
            type="button"
            className="text-ink-soft hover:text-ink-strong text-sm underline underline-offset-4"
            onClick={() => setWeek(saved)}
          >
            Undo changes
          </button>
        )}
      </div>
    </Section>
  );
}
