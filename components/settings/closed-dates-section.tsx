'use client';

import { BookedThen } from '@/components/schedule/booked-then';
import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { datesInWords, timesInWords } from '@/lib/calendar/away-words';
import {
  type BookedVisit,
  type ClosedDates,
  ScheduleRequestError,
  removeClosedDates,
  saveClosedDates,
} from '@/lib/schedule/schedule-client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Section } from './section';

const label = 'text-ink mb-1 block text-sm font-medium';

/**
 * Holidays and other dates with hours of their own (#270). They stand in for
 * the week's hours on the booking page, at the desk and on the calendar.
 */
export function ClosedDatesSection({
  businessId,
  businessSlug,
  today,
  dates,
}: {
  businessId: string;
  businessSlug: string;
  today: string;
  dates: ClosedDates[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const openAgain = async (span: ClosedDates) => {
    setBusy(span.from);
    try {
      await removeClosedDates(businessId, span);
      toast.success(`Usual hours on ${datesInWords(span.from, span.until)}`);
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof ScheduleRequestError
          ? error.message
          : 'That didn’t save. Try again.'
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <Section
      title="Holidays and closed dates"
      description="Days you’re closed, or keep different hours. Clients can’t book outside them."
    >
      {dates.length > 0 && (
        <ul
          data-closed-dates
          className="border-line divide-line mb-4 divide-y border-y"
        >
          {dates.map(span => (
            <li
              key={span.from}
              className="flex items-center justify-between gap-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-ink-strong font-medium">
                  {datesInWords(span.from, span.until)}
                </p>
                <p className="text-ink-soft text-sm">
                  {span.name ? `${span.name}. ` : ''}
                  {span.hours
                    ? `Open ${timesInWords(span.hours.open, span.hours.close)}`
                    : 'Closed'}
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={busy === span.from}
                onClick={() => openAgain(span)}
                aria-label={`Remove ${datesInWords(span.from, span.until)}`}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" onClick={() => setOpen(true)}>
        Add a date
      </Button>

      <BottomSheet open={open} onOpenChange={setOpen}>
        {open && (
          <BottomSheetContent
            dock="right"
            onDragClose={() => setOpen(false)}
            className="bg-surface-raised shadow-lit"
            data-closed-sheet
          >
            <ClosedForm
              businessId={businessId}
              businessSlug={businessSlug}
              today={today}
              onDone={() => {
                setOpen(false);
                router.refresh();
              }}
            />
          </BottomSheetContent>
        )}
      </BottomSheet>
    </Section>
  );
}

function ClosedForm({
  businessId,
  businessSlug,
  today,
  onDone,
}: {
  businessId: string;
  businessSlug: string;
  today: string;
  onDone: () => void;
}) {
  const [dates, setDates] = useState({
    from: '',
    until: '',
    name: '',
    opens: false,
    open: '10:00',
    close: '15:00',
  });
  const [visits, setVisits] = useState<BookedVisit[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const change = (next: Partial<typeof dates>) => {
    setDates(current => ({ ...current, ...next }));
    setVisits([]);
    setProblem(null);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dates.from) {
      setProblem('Pick a day.');
      return;
    }
    const until = dates.until || dates.from;
    setBusy(true);
    setProblem(null);
    try {
      await saveClosedDates(businessId, {
        from: dates.from,
        until,
        name: dates.name,
        hours: dates.opens ? { open: dates.open, close: dates.close } : null,
        seen: visits.map(visit => visit.id),
      });
      toast.success(
        `${dates.opens ? 'New hours' : 'Closed'} on ${datesInWords(dates.from, until)}`
      );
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

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-5">
      <div>
        <BottomSheetTitle className="text-xl">Add a date</BottomSheetTitle>
        <BottomSheetDescription>
          A holiday, or a day you open late or close early.
        </BottomSheetDescription>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="closed-from" className={label}>
            First day
          </label>
          <Input
            id="closed-from"
            type="date"
            min={today}
            value={dates.from}
            onChange={event =>
              change({
                from: event.target.value,
                ...(event.target.value > dates.until && {
                  until: event.target.value,
                }),
              })
            }
          />
        </div>
        <div>
          <label htmlFor="closed-until" className={label}>
            Last day
          </label>
          <Input
            id="closed-until"
            type="date"
            min={dates.from || today}
            value={dates.until}
            onChange={event => change({ until: event.target.value })}
          />
        </div>
      </div>
      <div>
        <label htmlFor="closed-name" className={label}>
          What for{' '}
          <span className="text-ink-muted font-normal">(optional)</span>
        </label>
        <Input
          id="closed-name"
          value={dates.name}
          maxLength={80}
          placeholder="New Year’s Day"
          onChange={event => change({ name: event.target.value })}
        />
      </div>
      <div className="flex items-center gap-3">
        <Checkbox
          id="closed-opens"
          checked={dates.opens}
          onCheckedChange={value => change({ opens: value === true })}
        />
        <label htmlFor="closed-opens" className="text-ink text-sm">
          Open, with different hours
        </label>
      </div>
      {dates.opens && (
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="closed-open" className={label}>
              Opens
            </label>
            <Input
              id="closed-open"
              type="time"
              step={900}
              value={dates.open}
              onChange={event => change({ open: event.target.value })}
              className="tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="closed-close" className={label}>
              Closes
            </label>
            <Input
              id="closed-close"
              type="time"
              step={900}
              value={dates.close}
              onChange={event => change({ close: event.target.value })}
              className="tabular-nums"
            />
          </div>
        </div>
      )}
      {visits.length > 0 && (
        <BookedThen businessSlug={businessSlug} visits={visits} />
      )}
      {problem && (
        <p role="alert" className="text-ink-error text-sm">
          {problem}
        </p>
      )}
      <div>
        <Button type="submit" disabled={busy}>
          {visits.length > 0 ? 'Save, and keep them booked' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
