'use client';

import type { Salon } from '@/components/booking/flow/booking-flow';
import { StepHeading } from '@/components/booking/flow/step-heading';
import { TicketCard } from '@/components/booking/flow/ticket-card';
import { TimePicker } from '@/components/booking/flow/time-picker';
import { buttonVariants } from '@/components/ui/button-variants';
import { useViewTransition } from '@/hooks/use-view-transition';
import {
  formatDay,
  formatTime,
  formatTimeRange,
} from '@/lib/booking/booking-format';
import { saveToCalendar } from '@/lib/booking/calendar-file';
import {
  BookingRequestError,
  type Slot,
} from '@/lib/booking/public-booking-client';
import {
  type VisitChange,
  changeVisit,
  fetchTimesToMove,
} from '@/lib/booking/visit-client';
import type { ClientVisit } from '@/lib/services/client-visit';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, useTransition } from 'react';

interface VisitManagerProps {
  /** The last part of the client's link. */
  signed: string;
  visit: ClientVisit;
  salon: Salon;
  email?: string;
  closedDays: string[];
  /** The salon's own words on cancelling, shown before someone does. */
  cancellationPolicy?: string;
  /** Where to book again, while the salon takes bookings online. */
  bookPath: string | null;
}

type Screen = 'visit' | 'time' | 'move' | 'cancel';

const link =
  'text-ink-strong decoration-line-strong hover:decoration-ink-strong underline underline-offset-4';

/**
 * A client's own visit (#84): the ticket they were given, and what they can
 * still do to it. The server decides what that is on every load and again on
 * every change; this only draws it.
 */
export function VisitManager({
  signed,
  visit,
  salon,
  email,
  closedDays,
  cancellationPolicy,
  bookPath,
}: VisitManagerProps) {
  const router = useRouter();
  const transition = useViewTransition();
  const [screen, setScreen] = useState<Screen>('visit');
  const [day, setDay] = useState(
    // Around when they were coming, which is where most moves go.
    visit.days.includes(visit.date) ? visit.date : visit.days[0]
  );
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const busy = sending || refreshing;

  const ticket = useRef<HTMLHeadingElement>(null);
  const entered = useRef(false);
  useEffect(() => {
    // Not on arrival: the page starts at its top, as any page does.
    if (!entered.current) {
      entered.current = true;
      return;
    }
    if (screen === 'visit') ticket.current?.focus();
    else document.querySelector<HTMLElement>('[data-step-heading]')?.focus();
  }, [screen]);

  const go = (next: Screen, change?: () => void) =>
    transition(() => {
      change?.();
      setFailure(null);
      setScreen(next);
    });

  const { start, end, staffId, staffName, totalPrice } = visit;
  const [from, until] = [start.getTime(), end.getTime()];
  const find = useCallback(
    (date: string, _stylist: string | null, signal: AbortSignal) =>
      fetchTimesToMove(
        signed,
        {
          start: new Date(from),
          end: new Date(until),
          staffId,
          staffName,
          totalPrice,
        },
        date,
        signal
      ),
    [signed, from, until, staffId, staffName, totalPrice]
  );

  const send = async (change: VisitChange) => {
    setSending(true);
    setFailure(null);
    try {
      const { emailed } = await changeVisit(signed, change);
      const words =
        change.action === 'move'
          ? 'Your appointment is moved.'
          : 'Your appointment is cancelled.';
      // The page's own data first, so the ticket never shows the old time.
      startRefresh(() => {
        router.refresh();
        setDone(
          emailed ? `${words} An email with the details is on its way.` : words
        );
        setSlot(null);
        setScreen('visit');
      });
    } catch (error) {
      const known = error instanceof BookingRequestError ? error : null;
      if (known?.type === 'SLOT_TAKEN') {
        go('time', () => {
          setSlot(null);
          setNotice(known.userMessage);
        });
      } else {
        setFailure(
          known?.userMessage ?? 'That didn’t go through. Try again in a moment.'
        );
      }
    } finally {
      setSending(false);
    }
  };

  const at = (instant: Date) =>
    `${formatDay(instant, salon.timezone)}, ${formatTime(instant, salon.timezone)}`;

  if (screen === 'time') {
    return (
      <>
        <TimePicker
          find={find}
          currency={salon.currency}
          timezone={salon.timezone}
          stylists={[
            { id: staffId, displayName: staffName, price: totalPrice },
          ]}
          stylist={null}
          onStylist={() => {}}
          days={visit.days}
          closedDays={closedDays}
          day={day}
          onDay={setDay}
          onPick={chosen =>
            go('move', () => {
              setSlot(chosen);
              setNotice(null);
            })
          }
          back={{ label: 'Keep my time', onClick: () => go('visit') }}
          notice={notice}
        />
        <p className="text-ink-soft mt-8 text-sm">
          Booked for {at(start)} with {staffName}.
        </p>
      </>
    );
  }

  if (screen === 'move' && slot) {
    return (
      <section aria-labelledby="step-move" className="max-w-md">
        <StepHeading id="step-move">Move your appointment?</StepHeading>
        <dl className="mt-6 space-y-4">
          <div>
            <dt className="text-ink-muted text-sm">Now</dt>
            <dd className="text-ink-soft line-through">{at(start)}</dd>
          </div>
          <div>
            <dt className="text-ink-muted text-sm">New time</dt>
            <dd className="text-ink-strong text-lg font-semibold tabular-nums">
              {formatDay(slot.startTime, salon.timezone)},{' '}
              {formatTimeRange(slot.startTime, slot.endTime, salon.timezone)}
            </dd>
          </div>
        </dl>
        <p className="text-ink-soft mt-4 text-sm">
          Still with {staffName}, for the same price.
        </p>
        <Answer
          yes="Move it"
          busy={busy}
          failure={failure}
          onYes={() =>
            send({ action: 'move', startTime: slot.startTime.toISOString() })
          }
          no="Choose another time"
          onNo={() => go('time', () => setSlot(null))}
        />
      </section>
    );
  }

  if (screen === 'cancel') {
    return (
      <section aria-labelledby="step-cancel" className="max-w-md">
        <StepHeading id="step-cancel">Cancel your appointment?</StepHeading>
        <p className="text-ink mt-4">
          {visit.services.map(service => service.name).join(' and ')} with{' '}
          {staffName}, {at(start)}.
        </p>
        <p className="text-ink-soft mt-2 text-sm">
          Someone else can book the time right away, so you may not get it back.
        </p>
        {cancellationPolicy && (
          <p className="border-line-strong text-ink mt-5 border-l-2 pl-4 text-sm leading-relaxed whitespace-pre-line">
            {cancellationPolicy}
          </p>
        )}
        <Answer
          yes="Cancel appointment"
          busy={busy}
          failure={failure}
          onYes={() => send({ action: 'cancel' })}
          no="Keep it"
          onNo={() => go('visit')}
        />
      </section>
    );
  }

  const { standing } = visit;
  const place = [salon.address, salon.city].filter(Boolean).join(', ');
  const services = visit.services.map(service => service.name).join(' and ');

  return (
    <section aria-labelledby="visit-heading">
      <p
        role="status"
        className="text-ink-strong mx-auto mb-5 max-w-md font-medium empty:hidden"
      >
        {done}
      </p>
      <TicketCard
        booked={visit}
        salon={salon}
        headingId="visit-heading"
        headingRef={ticket}
        standing={
          standing.kind === 'cancelled' || standing.kind === 'over'
            ? standing.kind
            : 'booked'
        }
      />
      <div className="mx-auto mt-6 max-w-md">
        {standing.kind === 'open' && (
          <>
            <div className="flex flex-col gap-3 sm:flex-row">
              {standing.canMove && (
                <button
                  type="button"
                  onClick={() => go('time', () => setDone(null))}
                  className={`${buttonVariants({ size: 'lg' })} sm:flex-1`}
                >
                  Change the time
                </button>
              )}
              <button
                type="button"
                onClick={() => go('cancel', () => setDone(null))}
                className={`${buttonVariants({ variant: 'outline', size: 'lg' })} sm:flex-1`}
              >
                Cancel appointment
              </button>
            </div>
            <p className="text-ink-soft mt-4 text-sm">
              You can do this until {at(standing.until)}.
              {!standing.canMove && (
                <>
                  {' '}
                  To change the time,{' '}
                  <Contact
                    name={salon.name}
                    phone={salon.phone}
                    email={email}
                  />
                  .
                </>
              )}
            </p>
          </>
        )}
        {standing.kind === 'ask' && (
          <p className="text-ink">
            {standing.late
              ? 'It’s too close to your appointment to change it online. If you can’t make it, '
              : 'To change or cancel, '}
            <Contact name={salon.name} phone={salon.phone} email={email} />.
          </p>
        )}
        {(standing.kind === 'open' || standing.kind === 'ask') && (
          <button
            type="button"
            onClick={() =>
              saveToCalendar({
                uid: `${visit.id}@lumina`,
                start,
                end,
                title: `${services} at ${salon.name}`,
                location: place || undefined,
                description: `With ${staffName}.`,
              })
            }
            className={`${link} mt-4 text-sm`}
          >
            Add to calendar
          </button>
        )}
        {(standing.kind === 'cancelled' || standing.kind === 'over') &&
          bookPath && (
            <a
              href={bookPath}
              className={`${buttonVariants({ size: 'lg' })} w-full`}
            >
              Book another appointment
            </a>
          )}
      </div>
    </section>
  );
}

/** "call Studio at 204 555 0100", with whatever the salon has given. */
function Contact({
  name,
  phone,
  email,
}: {
  name: string;
  phone?: string;
  email?: string;
}) {
  if (phone) {
    return (
      <>
        call {name} at{' '}
        <a href={`tel:${phone}`} className={`${link} whitespace-nowrap`}>
          {phone}
        </a>
      </>
    );
  }
  if (email) {
    return (
      <>
        email {name} at{' '}
        <a href={`mailto:${email}`} className={`${link} break-all`}>
          {email}
        </a>
      </>
    );
  }
  return <>get in touch with {name}</>;
}

function Answer({
  yes,
  no,
  busy,
  failure,
  onYes,
  onNo,
}: {
  yes: string;
  no: string;
  busy: boolean;
  failure: string | null;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <>
      {failure && (
        <p role="alert" className="text-ink-strong mt-6 text-sm font-medium">
          {failure}
        </p>
      )}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onYes}
          disabled={busy}
          aria-busy={busy}
          className={`${buttonVariants({ size: 'lg' })} sm:flex-1`}
        >
          {yes}
        </button>
        <button
          type="button"
          onClick={onNo}
          disabled={busy}
          className={`${buttonVariants({ variant: 'outline', size: 'lg' })} sm:flex-1`}
        >
          {no}
        </button>
      </div>
    </>
  );
}
