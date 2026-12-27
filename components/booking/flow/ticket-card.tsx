import {
  formatDay,
  formatMoney,
  formatTimeRange,
} from '@/lib/booking/booking-format';
import type { Booked } from '@/lib/booking/public-booking-client';
import { logoPlateClass } from '@/lib/branding/logo-plate';
import type { Ref } from 'react';
import type { Salon } from './booking-flow';

/** What the ticket draws: the booking, and the salon it is at. */
export type TicketBooking = Pick<
  Booked,
  'start' | 'end' | 'staffName' | 'services' | 'totalPrice'
> & { confirmationNumber?: string };
export type TicketSalon = Pick<
  Salon,
  | 'name'
  | 'timezone'
  | 'currency'
  | 'address'
  | 'city'
  | 'phone'
  | 'logo'
  | 'logoPlate'
  | 'preset'
  | 'band'
>;

const HEADINGS = {
  booked: 'You’re booked',
  over: 'Your appointment',
  cancelled: 'Cancelled',
};

/**
 * The ticket itself (docs/visual-language.md, "Signature moments", 2): Lit,
 * with the salon's band across its top and its logo on it, the date in
 * Fraunces 40/44, and a stub with the confirmation number below a
 * perforation. The booking flow shows it once the server confirms
 * (`booking-ticket.tsx`); the home page shows one as an example (#210).
 */
export function TicketCard({
  booked,
  salon,
  headingId,
  headingRef,
  standing = 'booked',
}: {
  booked: TicketBooking;
  salon: TicketSalon;
  headingId: string;
  /** Where focus lands once booked. Without it the ticket is an example. */
  headingRef?: Ref<HTMLHeadingElement>;
  standing?: keyof typeof HEADINGS;
}) {
  // Nobody has booked on an example, so it adds no heading to its page.
  const Heading = headingRef ? 'h2' : 'p';
  const day = formatDay(booked.start, salon.timezone);
  const [weekday, date] = day.split(', ');
  const when = formatTimeRange(booked.start, booked.end, salon.timezone);
  const place = [salon.address, salon.city].filter(Boolean).join(', ');

  return (
    <div
      data-ticket
      className="border-line bg-surface-raised shadow-lit motion-reduce:animate-reveal relative mx-auto max-w-md overflow-hidden rounded-2xl border [view-transition-name:booking-summary]"
    >
      <div
        data-salon-band={salon.preset}
        aria-hidden="true"
        className="h-14 bg-(--salon-band-light) dark:bg-(--salon-band-dark)"
        style={
          {
            '--salon-band-light': salon.band.light,
            '--salon-band-dark': salon.band.dark,
          } as React.CSSProperties
        }
      />
      {salon.logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={salon.logo}
          alt=""
          className={`${logoPlateClass(salon.logoPlate)} border-line relative -mt-7 ml-6 size-14 rounded-xl border object-contain p-1`}
        />
      )}

      <div className="px-6 pt-5 pb-6">
        <Heading
          id={headingId}
          ref={headingRef}
          tabIndex={headingRef ? -1 : undefined}
          className="text-ink-strong flex items-center gap-2 text-sm font-semibold outline-none"
        >
          {standing === 'booked' && <Check />}
          {HEADINGS[standing]}
        </Heading>

        <p
          className={`font-display mt-4 text-[2.5rem] leading-[2.75rem] ${standing === 'cancelled' ? 'text-ink-muted line-through decoration-1' : 'text-ink-strong'}`}
        >
          {weekday},
          <br />
          {date}
        </p>
        <p className="text-ink-strong mt-3 text-lg font-semibold tabular-nums">
          {when}
        </p>
        <p className="text-ink-soft text-sm">
          with {booked.staffName} at {salon.name}
        </p>

        <dl className="mt-5 space-y-1 text-sm tabular-nums">
          {booked.services.map(service => (
            <div key={service.id} className="flex justify-between gap-4">
              <dt className="text-ink">{service.name}</dt>
              <dd className="text-ink">
                {formatMoney(service.price, salon.currency)}
              </dd>
            </div>
          ))}
          {booked.services.length > 1 && (
            <div className="text-ink-strong flex justify-between gap-4 font-medium">
              <dt>Total</dt>
              <dd>{formatMoney(booked.totalPrice, salon.currency)}</dd>
            </div>
          )}
        </dl>
      </div>

      {/* The perforation: a dashed rule between two notches cut from the
          edges, each a circle of the page's own canvas. */}
      <div aria-hidden="true" className="relative h-0">
        <div className="border-line-strong mx-6 border-t border-dashed" />
        <span className="border-line-strong bg-canvas absolute -top-3 -left-3 size-6 rounded-full border" />
        <span className="border-line-strong bg-canvas absolute -top-3 -right-3 size-6 rounded-full border" />
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-6 px-6 pt-5 pb-6">
        {booked.confirmationNumber && (
          <div>
            <p className="text-ink-muted text-xs">Confirmation</p>
            <p className="text-ink-strong mt-0.5 font-semibold tracking-wide tabular-nums">
              {booked.confirmationNumber}
            </p>
          </div>
        )}
        <div
          className={`text-ink-soft text-xs leading-5 ${booked.confirmationNumber ? 'text-right' : ''}`}
        >
          {place && <p>{place}</p>}
          {salon.phone && <p>{salon.phone}</p>}
        </div>
      </div>
    </div>
  );
}

function Check() {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="text-ink-success size-5"
    >
      <circle
        cx="10"
        cy="10"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M6 10.5l2.75 2.75L14 8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
        strokeDasharray={1}
        className="animate-draw [animation-delay:160ms] motion-reduce:animate-none"
      />
    </svg>
  );
}
