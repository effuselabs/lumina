'use client';

import { Button } from '@/components/ui/button';
import { fieldBase, fieldTone } from '@/components/ui/field-styles';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { clockLabel } from '@/lib/calendar/day-layout';
import {
  type DeskCatalogue,
  DeskRequestError,
  fetchDeskCatalogue,
} from '@/lib/desk/desk-client';
import { formatCents, parseMoney } from '@/lib/sales/settle';
import type { CalendarVisit } from '@/lib/services/calendar-day';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';

const select = cn(fieldBase, fieldTone.default, 'h-10 px-3');

export interface ChangeTo {
  staffId: string;
  services: { id: string; duration: number; price: number }[];
}

/** A service on the visit, its fields as typed. */
interface Row {
  id: string;
  name: string;
  minutes: string;
  price: string;
}

const typed = (price: number) => price.toFixed(2);

/**
 * What a booked visit is for (#271): add the trim they asked for on the
 * phone, give the colour the longer slot it needs, or hand the visit to
 * someone else. It keeps its start; the foot says when it now ends and what
 * it comes to.
 */
export function ChangeForm({
  businessId,
  visit,
  currency,
  onSave,
  onClose,
}: {
  businessId: string;
  visit: CalendarVisit;
  currency: string;
  /**
   * Whether it was saved: false when they thought better of it. Rejects with
   * words to show when it can't be.
   */
  onSave: (to: ChangeTo) => Promise<boolean>;
  onClose: () => void;
}) {
  const [menu, setMenu] = useState<DeskCatalogue | null>(null);
  const [staffId, setStaffId] = useState(visit.staffId);
  const [rows, setRows] = useState<Row[]>(() =>
    visit.services.map(service => ({
      id: service.id,
      name: service.name,
      minutes: String(service.duration),
      price: typed(service.price),
    }))
  );
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchDeskCatalogue(businessId, controller.signal)
      .then(setMenu)
      .catch(() => {
        if (!controller.signal.aborted) {
          setProblem(
            'The services couldn’t be loaded. Close this and try again.'
          );
        }
      });
    return () => controller.abort();
  }, [businessId]);

  /** What this stylist charges for a service, or null if they don't do it. */
  const theirs = (serviceId: string, stylist: string) =>
    menu?.services
      .find(service => service.id === serviceId)
      ?.staff.find(person => person.id === stylist)?.price ?? null;

  const change = (next: Row[]) => {
    setRows(next);
    setProblem(null);
  };
  const edit = (id: string, to: Partial<Row>) =>
    change(rows.map(row => (row.id === id ? { ...row, ...to } : row)));

  /** Their own prices come with them, unless a price was typed. */
  const hand = (to: string) => {
    change(
      rows.map(row => {
        const before = theirs(row.id, staffId);
        const after = theirs(row.id, to);
        return after !== null && before !== null && row.price === typed(before)
          ? { ...row, price: typed(after) }
          : row;
      })
    );
    setStaffId(to);
  };

  const able = (menu?.staff ?? []).filter(
    person =>
      person.id === visit.staffId ||
      rows.every(row => theirs(row.id, person.id) !== null)
  );
  const more = (menu?.services ?? []).filter(
    service =>
      !rows.some(row => row.id === service.id) &&
      service.staff.some(person => person.id === staffId)
  );

  const read = rows.map(row => ({
    id: row.id,
    duration: /^\d{1,3}$/.test(row.minutes) ? Number(row.minutes) : null,
    cents: parseMoney(row.price),
  }));
  const length = read.reduce((sum, row) => sum + (row.duration ?? 0), 0);
  const total = read.reduce((sum, row) => sum + (row.cents ?? 0), 0);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const services = read.flatMap(({ id, duration, cents }) =>
      duration !== null && cents !== null
        ? [{ id, duration, price: cents / 100 }]
        : []
    );
    if (services.length < rows.length) {
      setProblem('Check the minutes and the prices.');
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      if (!(await onSave({ staffId, services }))) setBusy(false);
    } catch (error) {
      setBusy(false);
      setProblem(
        error instanceof DeskRequestError
          ? error.userMessage
          : 'That didn’t save. Check the connection and try again.'
      );
    }
  };

  return (
    <form
      id="visit-change"
      aria-label="Change this visit"
      noValidate
      onSubmit={save}
      className="border-line bg-surface grid gap-4 rounded-lg border p-4"
    >
      {!menu && !problem && (
        <div aria-busy="true">
          <Skeleton className="h-32 w-full rounded-lg" />
          <span className="sr-only">Loading the services</span>
        </div>
      )}
      {menu && (
        <>
          <ul className="divide-line-soft -mt-2 divide-y">
            {rows.map(row => (
              <li key={row.id} data-change-service={row.id} className="py-3">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <span className="text-ink-strong text-sm font-medium">
                    {row.name}
                  </span>
                  {rows.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove ${row.name}`}
                      onClick={() =>
                        change(rows.filter(other => other.id !== row.id))
                      }
                      className="text-ink-muted hover:text-ink-strong focus-visible:outline-focus -m-1 rounded-md p-2 focus-visible:outline-2"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1 text-sm">
                    <span className="text-ink-soft">Minutes</span>
                    <Input
                      inputMode="numeric"
                      aria-label={`Minutes for ${row.name}`}
                      value={row.minutes}
                      onChange={event =>
                        edit(row.id, { minutes: event.target.value })
                      }
                      className="tabular-nums"
                    />
                  </label>
                  <label className="grid gap-1 text-sm">
                    <span className="text-ink-soft">Price</span>
                    <Input
                      inputMode="decimal"
                      aria-label={`Price of ${row.name}`}
                      value={row.price}
                      onChange={event =>
                        edit(row.id, { price: event.target.value })
                      }
                      className="tabular-nums"
                    />
                  </label>
                </div>
              </li>
            ))}
          </ul>
          {more.length > 0 && (
            <select
              aria-label="Add a service"
              className={select}
              value=""
              onChange={event => {
                const service = more.find(
                  each => each.id === event.target.value
                );
                if (!service) return;
                change([
                  ...rows,
                  {
                    id: service.id,
                    name: service.name,
                    minutes: String(service.duration),
                    price: typed(theirs(service.id, staffId) ?? service.price),
                  },
                ]);
              }}
            >
              <option value="">Add a service</option>
              {more.map(service => (
                <option key={service.id} value={service.id}>
                  {service.name}
                </option>
              ))}
            </select>
          )}
          <label className="grid gap-1.5 text-sm">
            <span className="text-ink-strong font-medium">Stylist</span>
            <select
              className={select}
              value={staffId}
              onChange={event => hand(event.target.value)}
            >
              {able.map(person => (
                <option key={person.id} value={person.id}>
                  {person.displayName}
                </option>
              ))}
            </select>
          </label>
          <p
            aria-live="polite"
            data-change-sum
            className="text-ink-soft text-sm tabular-nums"
          >
            {clockLabel(visit.start)} to {clockLabel(visit.start + length)},{' '}
            <span className="text-ink-strong font-semibold">
              {formatCents(total, currency)}
            </span>
          </p>
        </>
      )}
      {problem && (
        <p role="alert" className="text-ink-error text-sm">
          {problem}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant="secondary"
          loading={busy}
          disabled={!menu}
        >
          Save changes
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          Keep it as it was
        </Button>
      </div>
    </form>
  );
}
