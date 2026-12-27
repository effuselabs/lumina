'use client';

import { dayLabels } from '@/lib/booking/booking-days';
import {
  type PartOfDay,
  formatDay,
  formatMoney,
  formatTime,
  partOfDay,
} from '@/lib/booking/booking-format';
import {
  type Availability,
  BookingRequestError,
  type Slot,
} from '@/lib/booking/public-booking-client';
import { useEffect, useRef, useState } from 'react';
import { StepHeading } from './step-heading';

interface TimePickerProps {
  /** One day's times. The same function until what is asked for changes. */
  find: (
    day: string,
    stylist: string | null,
    signal: AbortSignal
  ) => Promise<Availability>;
  currency: string;
  timezone: string;
  /** Who can do every service in the visit, and what they charge for it. */
  stylists: { id: string; displayName: string; price: number }[];
  stylist: string | null;
  onStylist: (id: string | null) => void;
  days: string[];
  closedDays: string[];
  day: string;
  onDay: (day: string) => void;
  /** A time, and the button that was tapped, which travels into the bar. */
  onPick: (slot: Slot, from: HTMLElement) => void;
  back: { label: string; onClick: () => void };
  /** Said once, after the time a client chose was taken by someone else. */
  notice: string | null;
}

type Load =
  | { state: 'loading' }
  | { state: 'failed'; message: string }
  | ({ state: 'ready' } & Availability);

const PARTS: PartOfDay[] = ['Morning', 'Afternoon', 'Evening'];

/**
 * Screen two: a strip of days, then the day's times by morning, afternoon
 * and evening. It opens on today; when today has no times it moves to the
 * next day that does, once, and says so. With "Anyone", each time is shown
 * once and goes to whoever is free then.
 *
 * Replaces a month calendar squeezed into a 225px card beside the time list
 * (#94): the strip reads at any width, with nothing to wrap.
 */
export function TimePicker({
  find,
  currency,
  timezone,
  stylists,
  stylist,
  onStylist,
  days,
  closedDays,
  day,
  onDay,
  onPick,
  back,
  notice,
}: TimePickerProps) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  // The day the page opened on, when it had no times and the page moved on.
  const [movedFrom, setMovedFrom] = useState<string | null>(null);
  const landed = useRef(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    // Only the latest request may draw: an older answer for another day,
    // arriving late, would show one day's times under another's name (#92).
    const controller = new AbortController();
    setLoad({ state: 'loading' });
    find(day, stylist, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        if (!landed.current) {
          landed.current = true;
          if (result.slots.length === 0 && result.nextAvailableDate) {
            setMovedFrom(day);
            onDay(result.nextAvailableDate);
            return;
          }
        }
        setLoad({ state: 'ready', ...result });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLoad({
          state: 'failed',
          message:
            error instanceof BookingRequestError
              ? error.userMessage
              : 'The times couldn’t be loaded. Check your connection and try again.',
        });
      });
    return () => controller.abort();
  }, [find, day, stylist, retry, onDay]);

  // Keep the chosen day in view as the strip scrolls sideways.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    strip.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [day]);

  const pickDay = (next: string) => {
    // A day the client chose is never moved on from, even if the answer for
    // the day the page opened on has not arrived yet.
    landed.current = true;
    setMovedFrom(null);
    onDay(next);
  };

  const label = dayLabels(day);
  // Said beside each name and time only where it depends on who does it.
  const priceOf = stylists.some(({ price }) => price !== stylists[0].price)
    ? (price: number) => ` ${formatMoney(price, currency)}`
    : () => '';

  return (
    <section aria-labelledby="step-time">
      <div className="flex items-baseline justify-between gap-4">
        <StepHeading id="step-time">Choose a time</StepHeading>
        <button
          type="button"
          onClick={back.onClick}
          className="text-ink-soft hover:text-ink-strong decoration-line-strong text-sm underline underline-offset-4"
        >
          {back.label}
        </button>
      </div>

      {notice && (
        <p role="alert" className="text-ink-strong mt-3 text-sm font-medium">
          {notice}
        </p>
      )}

      {stylists.length > 1 && (
        <fieldset className="mt-6">
          <legend className="text-ink-soft mb-2 text-sm font-medium">
            With
          </legend>
          <div className="flex flex-wrap gap-2">
            {[
              { id: null, displayName: 'Anyone', price: null },
              ...stylists,
            ].map(option => (
              <label
                key={option.id ?? 'anyone'}
                className="border-line-strong text-ink has-checked:bg-ink-strong has-checked:border-ink-strong has-checked:text-canvas has-focus-visible:outline-focus hover:border-ink-strong flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition-colors duration-(--duration-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
              >
                <input
                  type="radio"
                  name="stylist"
                  className="sr-only"
                  checked={stylist === option.id}
                  onChange={() => onStylist(option.id)}
                />
                {option.displayName}
                {option.price !== null && priceOf(option.price)}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <div className="mt-6">
        <p className="text-ink-soft mb-2 text-sm font-medium">{label.month}</p>
        <div
          ref={strip}
          role="group"
          aria-label="Day"
          className="-mx-4 flex snap-x [scrollbar-width:thin] gap-1.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0"
        >
          {days.map(date => {
            const labels = dayLabels(date);
            const closed = closedDays.includes(date);
            const chosen = date === day;
            return (
              <button
                key={date}
                type="button"
                disabled={closed}
                aria-pressed={chosen}
                onClick={() => pickDay(date)}
                className={`focus-visible:outline-focus relative flex h-16 w-14 shrink-0 snap-start flex-col items-center justify-center rounded-xl border tabular-nums transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  chosen
                    ? 'border-ink-strong bg-ink-strong text-canvas'
                    : closed
                      ? 'text-ink-faint border-transparent'
                      : 'border-line text-ink-strong hover:border-ink-strong'
                }`}
              >
                <span className="sr-only">
                  {`${labels.full}${closed ? ', closed' : ''}`}
                </span>
                <span
                  aria-hidden="true"
                  className={`text-xs ${chosen ? '' : closed ? '' : 'text-ink-muted'}`}
                >
                  {labels.weekday}
                </span>
                <span
                  aria-hidden="true"
                  className="text-lg leading-6 font-semibold"
                >
                  {labels.day}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {movedFrom && (
        <p role="status" className="text-ink-soft mt-3 text-sm">
          No times on {dayLabels(movedFrom).full}. Showing {label.full}, the
          next day with free times.
        </p>
      )}

      <div className="mt-6 min-h-48" aria-busy={load.state === 'loading'}>
        {load.state === 'loading' && <TimesLoading />}
        {load.state === 'failed' && (
          <div role="alert" className="text-ink-soft">
            <p>{load.message}</p>
            <button
              type="button"
              onClick={() => setRetry(count => count + 1)}
              className="text-ink-strong decoration-line-strong hover:decoration-ink-strong mt-2 text-sm font-medium underline underline-offset-4"
            >
              Try again
            </button>
          </div>
        )}
        {load.state === 'ready' && (
          <Times
            availability={load}
            timezone={timezone}
            dayName={label.full}
            priceOf={stylist ? () => '' : priceOf}
            onPick={onPick}
            onDay={pickDay}
            onStylist={onStylist}
          />
        )}
      </div>
    </section>
  );
}

function TimesLoading() {
  return (
    <div aria-hidden="true" className="space-y-3">
      <div className="bg-line h-4 w-24 animate-pulse rounded-md" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="bg-line h-11 animate-pulse rounded-lg" />
        ))}
      </div>
      <span className="sr-only">Finding free times</span>
    </div>
  );
}

const timeButton =
  'border-line-strong text-ink-strong hover:border-ink-strong hover:bg-surface-sunken focus-visible:outline-focus rounded-lg border font-medium tabular-nums transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2';

function Times({
  availability,
  timezone,
  dayName,
  priceOf,
  onPick,
  onDay,
  onStylist,
}: {
  availability: Availability;
  timezone: string;
  dayName: string;
  /** The price, or nothing where everyone charges the same. */
  priceOf: (price: number) => string;
  onPick: (slot: Slot, from: HTMLElement) => void;
  onDay: (day: string) => void;
  onStylist: (id: string | null) => void;
}) {
  const { slots, alternatives, nextAvailableDate } = availability;

  if (slots.length === 0) {
    return (
      <div>
        <p className="text-ink-strong font-medium">No times on {dayName}.</p>
        {nextAvailableDate && (
          <button
            type="button"
            onClick={() => onDay(nextAvailableDate)}
            className="text-ink-strong decoration-line-strong hover:decoration-ink-strong mt-2 text-sm underline underline-offset-4"
          >
            Next free day: {dayLabels(nextAvailableDate).full}
          </button>
        )}
        {alternatives.length > 0 && (
          <>
            <p className="text-ink-soft mt-6 mb-2 text-sm">
              Other times that are free:
            </p>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2">
              {alternatives.map(slot => (
                <button
                  key={`${slot.staffId}-${slot.startTime.getTime()}`}
                  type="button"
                  onClick={event => {
                    onStylist(slot.staffId);
                    onPick(slot, event.currentTarget);
                  }}
                  className={`${timeButton} flex min-h-14 flex-col items-start justify-center px-3 py-2 text-left text-sm`}
                >
                  <span>{formatDay(slot.startTime, timezone)}</span>
                  <span className="text-ink-muted font-normal">
                    {formatTime(slot.startTime, timezone)} with {slot.staffName}
                    {priceOf(slot.totalPrice)}
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  // With "Anyone", each time once: the first stylist free then takes it.
  const unique = new Map<number, Slot>();
  for (const slot of slots) {
    if (!unique.has(slot.startTime.getTime())) {
      unique.set(slot.startTime.getTime(), slot);
    }
  }
  const ordered = [...unique.values()].sort(
    (a, b) => a.startTime.getTime() - b.startTime.getTime()
  );

  return (
    <div className="space-y-6">
      {PARTS.map(part => {
        const inPart = ordered.filter(
          slot => partOfDay(slot.startTime, timezone) === part
        );
        if (inPart.length === 0) return null;
        return (
          <div key={part} role="group" aria-label={part}>
            <h3 className="text-ink-soft mb-2 text-sm font-medium">{part}</h3>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
              {inPart.map(slot => (
                <button
                  key={slot.startTime.getTime()}
                  type="button"
                  onClick={event => onPick(slot, event.currentTarget)}
                  className={`${timeButton} min-h-11 text-sm`}
                >
                  {formatTime(slot.startTime, timezone)}
                  <span className="text-ink-muted block text-xs font-normal empty:hidden">
                    {priceOf(slot.totalPrice)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
