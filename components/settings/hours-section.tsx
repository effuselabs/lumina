'use client';

import {
  DAY_KEYS,
  DAY_LABELS,
  WeekRows,
  weekBody,
} from '@/components/schedule/week-rows';
import { Button } from '@/components/ui/button';
import type { SalonSettings } from '@/lib/services/business-settings';
import { saveSalonHours } from '@/lib/settings/settings-client';
import Link from 'next/link';
import { useState } from 'react';
import { SaveStatus, Section, useSave } from './section';

type Day = SalonSettings['hours'][number];

/** "Sunday", "Sunday and Monday", "Sunday, Monday and Tuesday". */
function listOf(days: number[]): string {
  const names = days.map(day => `${DAY_LABELS[day]}s`);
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
  staffHref,
  initial,
  staffedDays,
}: {
  businessId: string;
  /** Where each stylist's own hours are set (#232). */
  staffHref: string;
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
    const body = weekBody(week);
    const snapshot = week;
    if (await run(() => saveSalonHours(businessId, body))) setSaved(snapshot);
  };

  const unstaffed = week
    .filter(day => day.isOpen && !staffedDays.includes(day.dayOfWeek))
    .map(day => day.dayOfWeek);
  const problemDay =
    state.kind === 'failed' && state.day
      ? DAY_KEYS.indexOf(state.day as never)
      : -1;

  return (
    <Section
      title="Opening hours"
      description="When clients can book online. Each stylist’s own hours still apply within them."
      aside={<SaveStatus state={state} />}
    >
      <WeekRows
        week={week}
        onChange={update}
        problemDay={problemDay}
        words={{ on: 'Open on', off: 'Closed', start: 'opens', end: 'closes' }}
      />

      {unstaffed.length > 0 && (
        <p data-unstaffed className="text-ink-soft mt-4 max-w-prose text-sm">
          No stylist works on {listOf(unstaffed)}, so clients will see the salon
          open with no times to book.{' '}
          <Link
            href={staffHref}
            className="text-ink-strong underline underline-offset-4"
          >
            Set stylists’ hours in Staff
          </Link>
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
