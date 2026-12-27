'use client';

import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/toast';
import { canBookAnyTime } from '@/lib/booking/booking-rules';
import {
  AWAY_KINDS,
  AWAY_NAMES,
  type AwayKind,
} from '@/lib/calendar/time-away';
import { announceBooked } from '@/lib/desk/booked';
import {
  type BookedVisit,
  ScheduleRequestError,
  type TimeAwayRecord,
  fetchTimeAway,
  removeTimeAway,
  saveTimeAway,
} from '@/lib/schedule/schedule-client';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BookedThen } from './booked-then';
import { DAY_LABELS, WEEK_ORDER } from './week-rows';

/** Where the sheet starts, from the calendar or a stylist's own page. */
export interface AwayStart {
  staffId: string;
  /** `YYYY-MM-DD` and `HH:MM` on the salon's clock. */
  date: string;
  time?: string;
  /** Change this one instead of entering a new one. */
  id?: string;
}

const chip =
  'border-line-strong text-ink has-checked:bg-ink-strong has-checked:border-ink-strong has-checked:text-canvas has-focus-visible:outline-focus hover:border-ink-strong flex h-10 cursor-pointer items-center justify-center rounded-full border px-4 text-sm font-medium transition-colors duration-(--duration-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2';
const label = 'text-ink mb-1 block text-sm font-medium';

/**
 * A day off, a sick day, a break or an hour blocked (#270). Anything booked
 * in that time is listed before it is saved, and stays booked.
 */
export default function AwaySheet({
  businessId,
  businessSlug,
  role,
  stylists,
  start,
  open,
  onOpenChange,
}: {
  businessId: string;
  businessSlug: string;
  role: string;
  /** Whom it can be for. */
  stylists: { id: string; displayName: string }[];
  start: AwayStart;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [record, setRecord] = useState<TimeAwayRecord | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { staffId, id } = start;

  useEffect(() => {
    if (!id) return;
    let current = true;
    fetchTimeAway(businessId, staffId)
      .then(all => {
        if (!current) return;
        const found = all.find(each => each.id === id);
        if (found) setRecord(found);
        else setProblem('That is over, so it stays as it was.');
      })
      .catch(() => current && setProblem('That couldn’t be loaded.'));
    return () => {
      current = false;
    };
  }, [businessId, staffId, id]);

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        dock="right"
        onDragClose={() => onOpenChange(false)}
        className="bg-surface-raised shadow-lit"
        data-away-sheet
      >
        <BottomSheetTitle className="text-xl">
          {id ? 'Change time away' : 'Time away'}
        </BottomSheetTitle>
        <BottomSheetDescription>
          It shows on the calendar, and clients can’t book it online.
        </BottomSheetDescription>
        {problem ? (
          <p role="alert" className="text-ink-soft py-6 text-sm">
            {problem}
          </p>
        ) : id && !record ? (
          <div aria-busy="true" className="py-6">
            <Skeleton className="h-40 w-full rounded-lg" />
          </div>
        ) : (
          <AwayForm
            businessId={businessId}
            businessSlug={businessSlug}
            manages={canBookAnyTime(role)}
            stylists={stylists}
            start={start}
            record={record}
            onDone={() => onOpenChange(false)}
          />
        )}
      </BottomSheetContent>
    </BottomSheet>
  );
}

/** Half an hour on, for a break that starts where someone tapped. */
function later(time: string): string {
  const [hour, minute] = time.split(':').map(Number);
  const at = Math.min(hour * 60 + minute + 30, 23 * 60 + 59);
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`;
}

const isWhole = (kind: AwayKind) => kind === 'DAY_OFF' || kind === 'SICK';

function AwayForm({
  businessId,
  businessSlug,
  manages,
  stylists,
  start,
  record,
  onDone,
}: {
  businessId: string;
  businessSlug: string;
  manages: boolean;
  stylists: { id: string; displayName: string }[];
  start: AwayStart;
  record: TimeAwayRecord | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const [staffId, setStaffId] = useState(start.staffId);
  const [away, setAway] = useState(() => {
    const time = start.time ?? '12:00';
    return {
      kind: record?.kind ?? ('BREAK' as AwayKind),
      from: record?.startDate ?? start.date,
      until: record?.endDate ?? record?.startDate ?? start.date,
      partOfDay: Boolean(record?.startTime && isWhole(record.kind)),
      startTime: record?.startTime ?? time,
      endTime: record?.endTime ?? later(time),
      repeats: Boolean(record && record.weekdays.length > 0),
      weekdays: record?.weekdays ?? [],
      note: record?.note ?? '',
    };
  });
  const [visits, setVisits] = useState<BookedVisit[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const change = (next: Partial<typeof away>) => {
    setAway(current => ({ ...current, ...next }));
    setVisits([]);
    setProblem(null);
  };

  const whole = isWhole(away.kind);
  const timed = !whole || away.partOfDay;
  const repeats = !whole && away.repeats;
  const kinds = AWAY_KINDS.filter(kind => manages || !isWhole(kind));

  const run = async (work: () => Promise<void>, said: string) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
      toast.success(said);
      announceBooked();
      router.refresh();
      onDone();
    } catch (error) {
      setBusy(false);
      if (error instanceof ScheduleRequestError && error.visits) {
        setVisits(error.visits);
      } else {
        setProblem(
          error instanceof ScheduleRequestError
            ? error.message
            : 'That didn’t save. Try again.'
        );
      }
    }
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    run(
      () =>
        saveTimeAway(
          businessId,
          staffId,
          {
            kind: away.kind,
            startDate: away.from,
            endDate: repeats
              ? // One ended on purpose keeps its end.
                record?.weekdays.length
                ? record.endDate
                : null
              : timed
                ? away.from
                : away.until,
            weekdays: repeats ? away.weekdays : [],
            startTime: timed ? away.startTime : null,
            endTime: timed ? away.endTime : null,
            note: away.note,
            seen: visits.map(visit => visit.id),
          },
          record?.id
        ),
      `${AWAY_NAMES[away.kind]} saved`
    );
  };

  return (
    <form onSubmit={save} noValidate className="mt-5 flex flex-col gap-5">
      {stylists.length > 1 && !record ? (
        <div>
          <label htmlFor="away-stylist" className={label}>
            For
          </label>
          <select
            id="away-stylist"
            className={cn(fieldBase, fieldTone.default, 'h-10 px-3')}
            value={staffId}
            onChange={event => {
              setStaffId(event.target.value);
              change({});
            }}
          >
            {stylists.map(person => (
              <option key={person.id} value={person.id}>
                {person.displayName}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="text-ink-strong text-sm font-semibold">
          {stylists.find(person => person.id === staffId)?.displayName}
        </p>
      )}

      <fieldset>
        <legend className={label}>What for</legend>
        <div className="flex flex-wrap gap-2">
          {kinds.map(kind => (
            <label key={kind} className={chip}>
              <input
                type="radio"
                name="away-kind"
                className="sr-only"
                checked={away.kind === kind}
                onChange={() => change({ kind })}
              />
              {AWAY_NAMES[kind]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="away-from" className={label}>
            {repeats ? 'Starting' : timed ? 'Day' : 'First day'}
          </label>
          <Input
            id="away-from"
            type="date"
            value={away.from}
            onChange={event =>
              change({
                from: event.target.value,
                // The last day follows until it is set later.
                ...(event.target.value > away.until && {
                  until: event.target.value,
                }),
              })
            }
          />
        </div>
        {!timed && (
          <div>
            <label htmlFor="away-until" className={label}>
              Last day
            </label>
            <Input
              id="away-until"
              type="date"
              min={away.from}
              value={away.until}
              onChange={event => change({ until: event.target.value })}
            />
          </div>
        )}
      </div>

      {whole && (
        <div className="flex items-center gap-3">
          <Checkbox
            id="away-part"
            checked={away.partOfDay}
            onCheckedChange={value => change({ partOfDay: value === true })}
          />
          <label htmlFor="away-part" className="text-ink text-sm">
            Only part of the day
          </label>
        </div>
      )}

      {timed && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="away-start" className={label}>
              From
            </label>
            <Input
              id="away-start"
              type="time"
              step={300}
              value={away.startTime}
              onChange={event =>
                change({
                  startTime: event.target.value,
                  ...(event.target.value >= away.endTime && {
                    endTime: later(event.target.value),
                  }),
                })
              }
              className="tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="away-end" className={label}>
              Until
            </label>
            <Input
              id="away-end"
              type="time"
              step={300}
              value={away.endTime}
              onChange={event => change({ endTime: event.target.value })}
              className="tabular-nums"
            />
          </div>
        </div>
      )}

      {!whole && (
        <div>
          <div className="flex items-center gap-3">
            <Checkbox
              id="away-repeats"
              checked={away.repeats}
              onCheckedChange={value => change({ repeats: value === true })}
            />
            <label htmlFor="away-repeats" className="text-ink text-sm">
              Every week
            </label>
          </div>
          {away.repeats && (
            <fieldset className="mt-3">
              <legend className="sr-only">Repeats on</legend>
              <div className="grid grid-cols-7 gap-1">
                {WEEK_ORDER.map(day => (
                  <label key={day} className={cn(chip, 'px-0')}>
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={away.weekdays.includes(day)}
                      onChange={event =>
                        change({
                          weekdays: event.target.checked
                            ? [...away.weekdays, day]
                            : away.weekdays.filter(each => each !== day),
                        })
                      }
                    />
                    <span className="sr-only">{DAY_LABELS[day]}</span>
                    <span aria-hidden="true">
                      {DAY_LABELS[day].slice(0, 2)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}

      <div>
        <label htmlFor="away-note" className={label}>
          Note <span className="text-ink-muted font-normal">(optional)</span>
        </label>
        <Input
          id="away-note"
          value={away.note}
          maxLength={200}
          onChange={event => change({ note: event.target.value })}
          aria-describedby="away-note-who"
        />
        <p id="away-note-who" className="text-ink-muted mt-1 text-xs">
          Others on the team see only that they’re away. The reason and the note
          are for owners, managers and the person.
        </p>
      </div>

      {visits.length > 0 && (
        <BookedThen businessSlug={businessSlug} visits={visits} />
      )}
      {problem && (
        <p role="alert" className="text-ink-error text-sm">
          {problem}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {visits.length > 0 ? 'Save, and keep them booked' : 'Save'}
        </Button>
        {record && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(
                () => removeTimeAway(businessId, staffId, record.id),
                record.weekdays.length ? 'It won’t repeat any more' : 'Removed'
              )
            }
          >
            {record.weekdays.length ? 'Stop repeating' : 'Remove'}
          </Button>
        )}
      </div>
    </form>
  );
}
