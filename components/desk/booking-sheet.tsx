'use client';

import { HEALTH_MAX } from '@/lib/clients/health';
import { usePrivacy } from '@/components/device/use-privacy';
import {
  BottomSheet,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { bookingDays, dayLabels, salonToday } from '@/lib/booking/booking-days';
import {
  type PartOfDay,
  formatDay,
  formatDuration,
  formatMoney,
  formatTime,
  partOfDay,
} from '@/lib/booking/booking-format';
import { announceBooked } from '@/lib/desk/booked';
import {
  type DeskCatalogue,
  type DeskClient,
  DeskRequestError,
  type DeskSlot,
  type NewDeskClient,
  type RebookedClient,
  bookAtDesk,
  fetchDeskCatalogue,
  fetchDeskSlots,
  searchDeskClients,
} from '@/lib/desk/desk-client';
import { cn } from '@/lib/utils';
import { Check, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BookingPrefill } from './desk-context';

const FORM = 'desk-booking';
const DAYS = 21;
const PARTS: PartOfDay[] = ['Morning', 'Afternoon', 'Evening'];

type Who =
  | { kind: 'none' }
  | { kind: 'existing'; client: DeskClient }
  /** Rebooking: whoever that visit was for, on file or not. */
  | { kind: 'again'; client: RebookedClient }
  | { kind: 'new'; draft: NewDeskClient };

type Load<T> =
  | { state: 'loading' }
  | { state: 'failed'; message: string }
  | { state: 'ready'; value: T };

/**
 * Booking a phone-in client without leaving the calendar (#159).
 *
 * The sheet follows a phone call: who is calling, what they want, with whom,
 * and when. As each is answered, the line at its foot reads the booking back
 * the way the person at the desk will say it down the phone, with the gaps
 * still to fill as links to them; the Book button sits under it. On a phone
 * it rises from the bottom; from 1024px it stands along the right edge, so
 * the calendar stays in view beside it.
 */
export default function BookingSheet({
  businessId,
  open,
  prefill,
  onOpenChange,
}: {
  businessId: string;
  open: boolean;
  prefill?: BookingPrefill;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [catalogue, setCatalogue] = useState<Load<DeskCatalogue>>({
    state: 'loading',
  });
  const privacy = usePrivacy();
  const [attempt, setAttempt] = useState(0);
  const [who, setWho] = useState<Who>(
    prefill?.client
      ? { kind: 'existing', client: prefill.client }
      : prefill?.again
        ? { kind: 'again', client: prefill.again }
        : { kind: 'none' }
  );
  const [basket, setBasket] = useState<string[]>(prefill?.serviceIds ?? []);
  const [stylist, setStylist] = useState<string | null>(
    prefill?.staffId ?? null
  );
  const [day, setDay] = useState<string | null>(null);
  const [anyTime, setAnyTime] = useState(false);
  const [slot, setSlot] = useState<DeskSlot | null>(null);
  const [note, setNote] = useState('');
  const [health, setHealth] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  // Bumped to reload the times, when the one chosen was just taken.
  const [timesRevision, setTimesRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setCatalogue({ state: 'loading' });
    fetchDeskCatalogue(businessId, controller.signal)
      .then(value => {
        setCatalogue({ state: 'ready', value });
        setDay(
          current =>
            current ??
            (prefill?.startTime
              ? salonToday(value.salon.timezone, new Date(prefill.startTime))
              : value.salon.today)
        );
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setCatalogue({
          state: 'failed',
          message:
            error instanceof DeskRequestError
              ? error.userMessage
              : 'The services couldn’t be loaded. Check the connection and try again.',
        });
      });
    return () => controller.abort();
  }, [businessId, attempt, prefill?.startTime]);

  const ready = catalogue.state === 'ready' ? catalogue.value : null;
  // Once the menu is in, to the search: a phone call starts with who it is.
  const loaded = ready !== null;
  useEffect(() => {
    if (loaded) document.getElementById('desk-client-search')?.focus();
  }, [loaded]);
  const chosen = useMemo(
    () =>
      ready
        ? basket.flatMap(id => ready.services.filter(s => s.id === id))
        : [],
    [ready, basket]
  );
  // Who can do every service in the visit.
  const stylists = useMemo(() => {
    if (!ready) return [];
    if (chosen.length === 0) return ready.staff;
    return ready.staff.filter(person =>
      chosen.every(service =>
        service.staff.some(other => other.id === person.id)
      )
    );
  }, [ready, chosen]);

  // A stylist who cannot do the visit is let go, rather than kept and offered
  // no times.
  useEffect(() => {
    if (stylist && !stylists.some(person => person.id === stylist)) {
      setStylist(null);
    }
  }, [stylist, stylists]);
  useEffect(() => {
    if (!stylist) setAnyTime(false);
  }, [stylist]);
  useEffect(() => setSlot(null), [basket, stylist, day, anyTime]);

  const finish = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    const gaps = [
      who.kind === 'none' ? 'client' : null,
      basket.length === 0 ? 'services' : null,
      slot ? null : 'time',
    ].filter((gap): gap is string => gap !== null);
    if (who.kind === 'new') {
      const { firstName, phone } = who.draft;
      if (!firstName.trim()) gaps.push('firstName');
      if (phone.trim() && phone.replace(/\D/g, '').length < 7) {
        gaps.push('phone');
      }
    }
    setMissing(gaps);
    if (gaps.length > 0 || !slot || who.kind === 'none') {
      focusGap(gaps[0]);
      return;
    }

    setSending(true);
    setFailure(null);
    try {
      const booked = await bookAtDesk(businessId, {
        serviceIds: basket,
        staffId: slot.staffId,
        startTime: slot.startTime,
        anyTime: !slot.inHours,
        over: slot.taken,
        client:
          who.kind === 'existing'
            ? { clientId: who.client.id }
            : who.kind === 'again'
              ? { sameAs: who.client.visitId }
              : {
                  ...who.draft,
                  firstName: who.draft.firstName.trim(),
                  lastName: who.draft.lastName.trim(),
                  phone: who.draft.phone.trim(),
                  email: who.draft.email.trim(),
                },
        notes: note.trim() || undefined,
        health: health.trim() || undefined,
      });
      const when = new Date(booked.appointment.startTime);
      toast.success(
        `Booked ${privacy.name(booked.client.name)} with ${booked.staff.displayName}`,
        {
          description: `${formatDay(when, ready.salon.timezone)} at ${formatTime(when, ready.salon.timezone)}${booked.client.emailed ? '. Confirmation emailed.' : ''}`,
        }
      );
      announceBooked();
      router.refresh();
      onOpenChange(false);
    } catch (error) {
      if (
        error instanceof DeskRequestError &&
        error.type === 'BOOKING_CONFLICT'
      ) {
        setSlot(null);
        setFailure('That time was just taken. Choose another.');
        setTimesRevision(count => count + 1);
      } else {
        setFailure(
          error instanceof DeskRequestError
            ? error.userMessage
            : 'The booking did not go through. Check the connection and try again.'
        );
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <BottomSheetContent
        dock="right"
        onDragClose={() => onOpenChange(false)}
        aria-describedby="desk-booking-description"
        data-desk-sheet
        // A phone call starts with who is calling.
        onOpenAutoFocus={event => {
          const search = document.getElementById('desk-client-search');
          if (search) {
            event.preventDefault();
            search.focus();
          }
        }}
        footer={
          ready && (
            <ReadBack
              ready={ready}
              who={who}
              chosen={chosen}
              stylist={stylists.find(person => person.id === stylist) ?? null}
              slot={slot}
              failure={failure}
              sending={sending}
            />
          )
        }
      >
        <div className="flex items-start justify-between gap-4 pb-2">
          <div>
            <BottomSheetTitle>New appointment</BottomSheetTitle>
            <BottomSheetDescription id="desk-booking-description">
              {ready
                ? `At ${ready.salon.name}. Times are the salon’s.`
                : 'Book a client in.'}
            </BottomSheetDescription>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="text-ink hover:bg-surface-sunken hover:text-ink-strong focus-visible:outline-focus inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg focus-visible:outline-2"
          >
            <X className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Close</span>
          </button>
        </div>

        {catalogue.state === 'loading' && <SheetLoading />}
        {catalogue.state === 'failed' && (
          <div role="alert" className="text-ink-soft py-8">
            <p>{catalogue.message}</p>
            <button
              type="button"
              onClick={() => setAttempt(count => count + 1)}
              className="text-ink-strong decoration-line-strong hover:decoration-ink-strong mt-2 text-sm font-medium underline underline-offset-4"
            >
              Try again
            </button>
          </div>
        )}

        {ready && day && (
          <form
            id={FORM}
            onSubmit={finish}
            noValidate
            className="divide-line space-y-0 divide-y pb-6"
          >
            <Section id="desk-client" title="Client">
              <ClientPicker
                businessId={businessId}
                who={who}
                onWho={next => {
                  setWho(next);
                  setMissing([]);
                }}
                missing={missing}
              />
            </Section>

            <Section
              id="desk-services"
              title="Services"
              aside={
                basket.length > 0 &&
                `${formatDuration(chosen.reduce((sum, s) => sum + s.duration, 0))}, ${formatMoney(
                  chosen.reduce((sum, s) => sum + s.price, 0),
                  ready.salon.currency
                )}`
              }
            >
              <ServiceList
                ready={ready}
                basket={basket}
                onToggle={id =>
                  setBasket(current =>
                    current.includes(id)
                      ? current.filter(other => other !== id)
                      : [...current, id].slice(0, ready.salon.maxServices)
                  )
                }
              />
            </Section>

            <Section id="desk-stylist" title="Stylist">
              <fieldset>
                <legend className="sr-only">Stylist</legend>
                <div className="flex flex-wrap gap-2">
                  {[{ id: null, displayName: 'Anyone free' }, ...stylists].map(
                    option => (
                      <label key={option.id ?? 'anyone'} className={chip}>
                        <input
                          type="radio"
                          name="desk-stylist"
                          className="sr-only"
                          checked={stylist === option.id}
                          onChange={() => setStylist(option.id)}
                        />
                        {option.displayName}
                      </label>
                    )
                  )}
                </div>
              </fieldset>
            </Section>

            <Section id="desk-time" title="Time">
              <TimePicker
                businessId={businessId}
                ready={ready}
                serviceIds={basket}
                stylist={stylist}
                day={day}
                onDay={setDay}
                anyTime={anyTime}
                onAnyTime={setAnyTime}
                slot={slot}
                onSlot={next => {
                  setSlot(next);
                  setFailure(null);
                }}
                wanted={prefill?.startTime}
                revision={timesRevision}
              />
            </Section>

            <Section id="desk-note" title="Note for the stylist">
              <Textarea
                id="desk-note-field"
                aria-label="Note for the stylist"
                value={note}
                maxLength={500}
                rows={2}
                onChange={event => setNote(event.target.value)}
                placeholder="Optional. The client sees it in their confirmation."
              />
            </Section>

            <Section id="desk-health" title="Allergies and health">
              <Textarea
                id="desk-health-field"
                aria-label="Allergies and health"
                value={health}
                maxLength={HEALTH_MAX}
                rows={2}
                onChange={event => setHealth(event.target.value)}
                placeholder="Optional. Only the stylist, the owner and managers see it."
              />
            </Section>
          </form>
        )}
      </BottomSheetContent>
    </BottomSheet>
  );
}

function focusGap(gap: string | undefined) {
  if (!gap) return;
  const target =
    gap === 'client'
      ? 'desk-client-search'
      : gap === 'services'
        ? 'desk-services'
        : gap === 'time'
          ? 'desk-time'
          : `desk-client-${gap}`;
  const node = document.getElementById(target);
  node?.scrollIntoView({ block: 'center' });
  (node?.matches('input, textarea')
    ? node
    : node?.querySelector<HTMLElement>('input, button')
  )?.focus({ preventScroll: true });
}

const chip =
  'border-line-strong text-ink has-checked:bg-ink-strong has-checked:border-ink-strong has-checked:text-canvas has-focus-visible:outline-focus hover:border-ink-strong flex h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium transition-colors duration-(--duration-fast) has-focus-visible:outline-2 has-focus-visible:outline-offset-2';

function Section({
  id,
  title,
  aside,
  children,
}: {
  id: string;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="py-5">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <h3
          id={`${id}-title`}
          className="text-ink-strong text-sm font-semibold"
        >
          {title}
        </h3>
        {aside && (
          <span className="text-ink-soft text-sm tabular-nums">{aside}</span>
        )}
      </div>
      {children}
    </section>
  );
}

function SheetLoading() {
  return (
    <div aria-busy="true" className="space-y-6 py-5">
      <Skeleton className="h-11 w-full rounded-lg" />
      <div className="space-y-2">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-11 w-full rounded-lg" />
        ))}
      </div>
      <span className="sr-only">Loading the services</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** What was typed, as a new client: digits are a phone, words are a name. */
function draftFrom(query: string): NewDeskClient {
  const text = query.trim();
  if (/^[\d\s()+.-]+$/.test(text)) {
    return { firstName: '', lastName: '', phone: text, email: '' };
  }
  const [firstName = '', ...rest] = text.split(/\s+/);
  return { firstName, lastName: rest.join(' '), phone: '', email: '' };
}

function ClientPicker({
  businessId,
  who,
  onWho,
  missing,
}: {
  businessId: string;
  who: Who;
  onWho: (who: Who) => void;
  missing: string[];
}) {
  const privacy = usePrivacy();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Load<DeskClient[]> | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setResults(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setResults({ state: 'loading' });
      searchDeskClients(businessId, text, controller.signal)
        .then(value => setResults({ state: 'ready', value }))
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setResults({
            state: 'failed',
            message:
              error instanceof DeskRequestError
                ? error.userMessage
                : 'Search failed. Try again.',
          });
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [businessId, query]);

  if (who.kind === 'existing' || who.kind === 'again') {
    const { client } = who;
    return (
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-ink-strong truncate font-medium">
            {client.firstName} {client.lastName}
          </p>
          <p className="text-ink-soft truncate text-sm tabular-nums">
            {client.phone
              ? privacy.phone(client.phone)
              : client.email
                ? privacy.email(client.email)
                : 'No phone or email on file'}
          </p>
        </div>
        <ChangeButton
          onClick={() => {
            onWho({ kind: 'none' });
            requestAnimationFrame(() =>
              document.getElementById('desk-client-search')?.focus()
            );
          }}
        >
          Change
        </ChangeButton>
      </div>
    );
  }

  if (who.kind === 'new') {
    const { draft } = who;
    const field = (
      key: keyof NewDeskClient,
      label: string,
      props: React.ComponentProps<typeof Input> = {}
    ) => (
      <div className={key === 'phone' || key === 'email' ? 'col-span-2' : ''}>
        <label
          htmlFor={`desk-client-${key}`}
          className="text-ink mb-1 block text-sm font-medium"
        >
          {label}
        </label>
        <Input
          id={`desk-client-${key}`}
          value={draft[key]}
          error={missing.includes(key)}
          onChange={event =>
            onWho({
              kind: 'new',
              draft: { ...draft, [key]: event.target.value },
            })
          }
          {...props}
        />
      </div>
    );
    return (
      <div>
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <p className="text-ink-soft text-sm">New client</p>
          <ChangeButton onClick={() => onWho({ kind: 'none' })}>
            Search instead
          </ChangeButton>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {field('firstName', 'First name', { autoComplete: 'off' })}
          {field('lastName', 'Last name (optional)', { autoComplete: 'off' })}
          {field('phone', 'Phone (optional)', {
            type: 'tel',
            autoComplete: 'off',
          })}
          {field('email', 'Email, for the confirmation (optional)', {
            type: 'email',
            autoComplete: 'off',
          })}
        </div>
        {!draft.phone.trim() && !draft.email.trim() && (
          <p className="text-ink-soft mt-3 text-sm">
            A name is enough. With a phone number or email, they’re added to
            your clients too.
          </p>
        )}
      </div>
    );
  }

  const text = query.trim();
  return (
    <div>
      <label htmlFor="desk-client-search" className="sr-only">
        Find a client by name or phone
      </label>
      <Input
        ref={input}
        id="desk-client-search"
        type="search"
        autoComplete="off"
        value={query}
        error={missing.includes('client')}
        placeholder="Name or phone number"
        onChange={event => setQuery(event.target.value)}
      />
      {results && (
        <div className="mt-2" aria-live="polite">
          {results.state === 'loading' && (
            <p className="text-ink-muted py-2 text-sm">Searching…</p>
          )}
          {results.state === 'failed' && (
            <p role="alert" className="text-ink-soft py-2 text-sm">
              {results.message}
            </p>
          )}
          <ul className="space-y-1" aria-label="Clients found">
            {results.state === 'ready' &&
              results.value.map(client => (
                <li key={client.id}>
                  <button
                    type="button"
                    onClick={() => onWho({ kind: 'existing', client })}
                    className={rowButton}
                  >
                    <span className="text-ink-strong font-medium">
                      {client.firstName} {client.lastName}
                    </span>
                    <span className="text-ink-soft ml-auto text-sm tabular-nums">
                      {client.phone
                        ? privacy.phone(client.phone)
                        : client.email && privacy.email(client.email)}
                    </span>
                  </button>
                </li>
              ))}
            <li>
              <button
                type="button"
                onClick={() => onWho({ kind: 'new', draft: draftFrom(text) })}
                className={rowButton}
              >
                <span className="text-ink-strong font-medium">
                  New client: {text}
                </span>
              </button>
            </li>
          </ul>
        </div>
      )}
      {!results && (
        <button
          type="button"
          onClick={() => onWho({ kind: 'new', draft: draftFrom('') })}
          className="text-ink-soft hover:text-ink-strong decoration-line-strong mt-2 text-sm underline underline-offset-4"
        >
          Someone new
        </button>
      )}
    </div>
  );
}

const rowButton =
  'hover:bg-surface-sunken focus-visible:outline-focus flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left transition-colors duration-(--duration-fast) focus-visible:outline-2';

function ChangeButton(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="text-ink-soft hover:text-ink-strong decoration-line-strong shrink-0 text-sm underline underline-offset-4"
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------- */

function ServiceList({
  ready,
  basket,
  onToggle,
}: {
  ready: DeskCatalogue;
  basket: string[];
  onToggle: (id: string) => void;
}) {
  const categories = [...new Set(ready.services.map(s => s.category))];
  const full = basket.length >= ready.salon.maxServices;
  return (
    <div className="space-y-4">
      {categories.map(category => (
        <fieldset key={category}>
          <legend className="text-ink-soft mb-1 text-xs font-medium">
            {category}
          </legend>
          <ul>
            {ready.services
              .filter(service => service.category === category)
              .map(service => {
                const picked = basket.includes(service.id);
                return (
                  <li key={service.id}>
                    <label
                      className={cn(
                        'hover:bg-surface-sunken has-focus-visible:outline-focus -mx-3 flex h-11 cursor-pointer items-center gap-3 rounded-lg px-3 transition-colors duration-(--duration-fast) has-focus-visible:outline-2',
                        !picked && full && 'cursor-not-allowed opacity-50'
                      )}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={picked}
                        disabled={!picked && full}
                        onChange={() => onToggle(service.id)}
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors duration-(--duration-fast)',
                          picked
                            ? 'border-ink-strong bg-ink-strong text-canvas'
                            : 'border-line-strong'
                        )}
                      >
                        {picked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span className="text-ink-strong min-w-0 flex-1 truncate text-sm">
                        {service.name}
                      </span>
                      <span className="text-ink-soft text-sm tabular-nums">
                        {formatDuration(service.duration)}
                      </span>
                      <span className="text-ink-strong w-14 text-right text-sm tabular-nums">
                        {formatMoney(service.price, ready.salon.currency)}
                      </span>
                    </label>
                  </li>
                );
              })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

const timeButton =
  'focus-visible:outline-focus h-10 rounded-lg border text-sm font-medium tabular-nums transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2';

function TimePicker({
  businessId,
  ready,
  serviceIds,
  stylist,
  day,
  onDay,
  anyTime,
  onAnyTime,
  slot,
  onSlot,
  wanted,
  revision,
}: {
  businessId: string;
  ready: DeskCatalogue;
  serviceIds: string[];
  stylist: string | null;
  day: string;
  onDay: (day: string) => void;
  anyTime: boolean;
  onAnyTime: (on: boolean) => void;
  slot: DeskSlot | null;
  onSlot: (slot: DeskSlot) => void;
  /** The time the sheet was opened at, chosen as soon as it is offered. */
  wanted?: string;
  revision: number;
}) {
  const { timezone } = ready.salon;
  const [times, setTimes] = useState<Load<DeskSlot[]> | null>(null);
  const [retry, setRetry] = useState(0);
  const serviceKey = serviceIds.join(',');
  const days = useMemo(
    () => bookingDays(ready.salon.today, DAYS),
    [ready.salon.today]
  );
  const wantedTaken = useRef(false);

  useEffect(() => {
    if (!serviceKey) {
      setTimes(null);
      return;
    }
    const controller = new AbortController();
    setTimes({ state: 'loading' });
    fetchDeskSlots(
      businessId,
      {
        serviceIds: serviceKey.split(','),
        date: day,
        staffId: stylist,
        anyTime,
      },
      controller.signal
    )
      .then(value => {
        setTimes({ state: 'ready', value });
        if (wanted && !wantedTaken.current) {
          const match = value.find(
            option =>
              new Date(option.startTime).getTime() ===
              new Date(wanted).getTime()
          );
          if (match) {
            wantedTaken.current = true;
            onSlot(match);
          }
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setTimes({
          state: 'failed',
          message:
            error instanceof DeskRequestError
              ? error.userMessage
              : 'Times couldn’t be loaded. Try again.',
        });
      });
    return () => controller.abort();
    // onSlot is a fresh closure each render; the request depends on the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId, serviceKey, stylist, day, anyTime, retry, revision, wanted]);

  // Keep the chosen day in the strip's view, sideways only: scrollIntoView
  // would scroll the sheet down to the strip as well.
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = strip.current;
    const chosenDay = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chosenDay) return;
    const left = chosenDay.offsetLeft - row.offsetLeft;
    if (
      left < row.scrollLeft ||
      left + chosenDay.offsetWidth > row.scrollLeft + row.clientWidth
    ) {
      row.scrollLeft = Math.max(0, left);
    }
  }, [day]);

  // With "Anyone free", each time once.
  const offered = useMemo(() => {
    if (times?.state !== 'ready') return [];
    const seen = new Set<string>();
    return times.value.filter(option => {
      if (seen.has(option.startTime)) return false;
      seen.add(option.startTime);
      return true;
    });
  }, [times]);

  return (
    <div>
      <div
        ref={strip}
        role="group"
        aria-label="Day"
        className="flex snap-x [scrollbar-width:thin] gap-1.5 overflow-x-auto pb-2"
      >
        {days.map(option => {
          const labels = dayLabels(option.date);
          const picked = option.date === day;
          return (
            <button
              key={option.date}
              type="button"
              aria-pressed={picked}
              aria-label={labels.full}
              onClick={() => onDay(option.date)}
              className={cn(
                'focus-visible:outline-focus flex h-14 w-12 shrink-0 snap-start flex-col items-center justify-center rounded-lg border tabular-nums transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2',
                picked
                  ? 'border-ink-strong bg-ink-strong text-canvas'
                  : 'border-line text-ink-strong hover:border-ink-strong'
              )}
            >
              <span className={cn('text-xs', !picked && 'text-ink-muted')}>
                {option.date === ready.salon.today ? 'Today' : labels.weekday}
              </span>
              <span className="text-base leading-5 font-semibold">
                {labels.day}
              </span>
            </button>
          );
        })}
      </div>

      {ready.canBookAnyTime && (
        <div className="mt-3 flex items-center justify-between gap-4">
          <label
            htmlFor="desk-any-time"
            className={cn('text-sm', stylist ? 'text-ink' : 'text-ink-muted')}
          >
            {stylist
              ? 'Show times outside their hours or already booked'
              : 'Choose a stylist to book outside their hours or over a visit'}
          </label>
          <Switch
            id="desk-any-time"
            checked={anyTime}
            disabled={!stylist}
            onCheckedChange={onAnyTime}
          />
        </div>
      )}

      <div className="mt-4" aria-busy={times?.state === 'loading'}>
        {!times && (
          <p className="text-ink-muted text-sm">
            Choose a service to see the free times.
          </p>
        )}
        {times?.state === 'loading' && (
          <div aria-hidden="true" className="grid grid-cols-4 gap-2">
            {Array.from({ length: 8 }, (_, index) => (
              <Skeleton key={index} className="h-10 rounded-lg" />
            ))}
          </div>
        )}
        {times?.state === 'failed' && (
          <div role="alert" className="text-ink-soft text-sm">
            <p>{times.message}</p>
            <button
              type="button"
              onClick={() => setRetry(count => count + 1)}
              className="text-ink-strong decoration-line-strong mt-1 font-medium underline underline-offset-4"
            >
              Try again
            </button>
          </div>
        )}
        {times?.state === 'ready' && offered.length === 0 && (
          <p className="text-ink-strong text-sm font-medium">
            No free times on {dayLabels(day).full}
            {stylist ? ' with this stylist' : ''}.
          </p>
        )}
        {times?.state === 'ready' && offered.length > 0 && (
          <div className="space-y-4">
            {PARTS.map(part => {
              const inPart = offered.filter(
                option =>
                  partOfDay(new Date(option.startTime), timezone) === part
              );
              if (inPart.length === 0) return null;
              return (
                <div key={part} role="group" aria-label={part}>
                  <h4 className="text-ink-soft mb-2 text-xs font-medium">
                    {part}
                  </h4>
                  <div className="grid grid-cols-4 gap-2">
                    {inPart.map(option => {
                      const picked = slot?.startTime === option.startTime;
                      const time = formatTime(
                        new Date(option.startTime),
                        timezone
                      );
                      return (
                        <button
                          key={option.startTime}
                          type="button"
                          aria-pressed={picked}
                          aria-label={
                            option.taken
                              ? `${time}, already booked`
                              : option.inHours
                                ? time
                                : `${time}, outside hours`
                          }
                          onClick={() => onSlot(option)}
                          className={cn(
                            timeButton,
                            picked
                              ? 'border-ink-strong bg-ink-strong text-canvas'
                              : option.inHours && !option.taken
                                ? 'border-line-strong text-ink-strong hover:border-ink-strong hover:bg-surface-sunken'
                                : 'border-line-strong text-ink hover:border-ink-strong border-dashed',
                            option.taken && 'line-through'
                          )}
                        >
                          {time}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * The booking read back as the desk will say it down the phone: "Ana Ruiz
 * for Cut and Colour with Mike on Thursday, December 10 at 2:30 PM". Before
 * that it reads "Client for a service with anyone free at a time", each gap
 * a link to where it is answered.
 */
function ReadBack({
  ready,
  who,
  chosen,
  stylist,
  slot,
  failure,
  sending,
}: {
  ready: DeskCatalogue;
  who: Who;
  chosen: DeskCatalogue['services'];
  stylist: { displayName: string } | null;
  slot: DeskSlot | null;
  failure: string | null;
  sending: boolean;
}) {
  const { timezone } = ready.salon;
  const name =
    who.kind === 'existing' || who.kind === 'again'
      ? `${who.client.firstName} ${who.client.lastName}`.trim()
      : who.kind === 'new'
        ? `${who.draft.firstName} ${who.draft.lastName}`.trim()
        : '';
  const services = chosen.map(service => service.name);
  const what =
    services.length > 1
      ? `${services.slice(0, -1).join(', ')} and ${services.at(-1)}`
      : services[0];
  const whom = slot ? slot.staffName : stylist?.displayName;
  const start = slot ? new Date(slot.startTime) : null;

  return (
    <div className="border-line bg-surface border-t px-6 pt-4 pb-2">
      <p aria-live="polite" data-read-back className="text-ink-soft text-base">
        <Part value={name} gap="Client" to="client" />
        {' for '}
        <Part value={what} gap="a service" to="services" />
        {' with '}
        <Part value={whom} gap="anyone free" to="stylist" quiet={!whom} />
        {start ? (
          <>
            {' on '}
            <Part value={formatDay(start, timezone)} to="time" />
            {' at '}
            <Part value={formatTime(start, timezone)} to="time" />
          </>
        ) : (
          <>
            {' at '}
            <Part gap="a time" to="time" />
          </>
        )}
        .
        {slot && !slot.inHours && (
          <span className="text-ink-strong"> Outside their hours.</span>
        )}
        {slot?.taken && (
          <span className="text-ink-strong">
            {' '}
            {slot.staffName} already has someone then.
          </span>
        )}
      </p>
      {failure && (
        <p role="alert" className="text-ink-error mt-2 text-sm font-medium">
          {failure}
        </p>
      )}
      <Button
        type="submit"
        form={FORM}
        variant="primary"
        size="lg"
        loading={sending}
        className="mt-3 w-full"
      >
        {slot?.taken ? 'Book both' : 'Book appointment'}
      </Button>
    </div>
  );
}

function Part({
  value,
  gap,
  to,
  quiet,
}: {
  value?: string;
  gap?: string;
  to: 'client' | 'services' | 'stylist' | 'time';
  /** A default that is a fine answer, not a gap: "anyone free". */
  quiet?: boolean;
}) {
  if (value) {
    return <span className="text-ink-strong font-semibold">{value}</span>;
  }
  if (quiet) return <span className="text-ink">{gap}</span>;
  return (
    <button
      type="button"
      onClick={() =>
        focusGap(to === 'stylist' ? undefined : to === 'client' ? 'client' : to)
      }
      className="text-ink-muted hover:text-ink-strong border-line-strong border-b border-dashed"
    >
      {gap}
    </button>
  );
}
