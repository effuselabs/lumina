'use client';

import { buttonVariants } from '@/components/ui/button-variants';
import {
  formatDay,
  formatMoney,
  formatTimeRange,
} from '@/lib/booking/booking-format';
import { calendarFile } from '@/lib/booking/calendar-file';
import type { Booked } from '@/lib/booking/public-booking-client';
import { useEffect, useRef } from 'react';
import type { Salon } from './booking-flow';

interface BookingTicketProps {
  booked: Booked;
  salon: Salon;
  onBookAnother: () => void;
}

/**
 * The booking, kept: what the summary bar becomes once the server confirms
 * (docs/visual-language.md, "Signature moments", 2). Lit, with the salon's
 * band across its top and its logo on it, the date in Fraunces 40/44 (the
 * one moment clients screenshot), and a stub with the confirmation number
 * below a perforation. The check draws over 200 ms from 160 ms, the actions
 * arrive 35 ms apart, and everything is still by 450 ms; under reduced
 * motion the ticket fades in over 120 ms and nothing moves.
 *
 * Built to stand on its own: the home page shows it (#210).
 */
export function BookingTicket({
  booked,
  salon,
  onBookAnother,
}: BookingTicketProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const day = formatDay(booked.start, salon.timezone);
  const [weekday, date] = day.split(', ');
  const when = formatTimeRange(booked.start, booked.end, salon.timezone);
  const place = [salon.address, salon.city].filter(Boolean).join(', ');

  const addToCalendar = () => {
    const file = calendarFile({
      uid: `${booked.confirmationNumber}@lumina`,
      start: booked.start,
      end: booked.end,
      title: `${booked.services.map(service => service.name).join(' and ')} at ${salon.name}`,
      location: place || undefined,
      description: `With ${booked.staffName}. Confirmation ${booked.confirmationNumber}.`,
    });
    const url = URL.createObjectURL(
      new Blob([file], { type: 'text/calendar' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'appointment.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };

  return (
    <section aria-labelledby="ticket-heading">
      <p role="status" className="sr-only">
        Booked for {day}, {when}.
      </p>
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
            className="bg-surface border-line relative -mt-7 ml-6 size-14 rounded-xl border object-contain p-1"
          />
        )}

        <div className="px-6 pt-5 pb-6">
          <h2
            id="ticket-heading"
            ref={heading}
            tabIndex={-1}
            className="text-ink-strong flex items-center gap-2 text-sm font-semibold outline-none"
          >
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
            You&rsquo;re booked
          </h2>

          <p className="font-display text-ink-strong mt-4 text-[2.5rem] leading-[2.75rem]">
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

        <div className="flex items-end justify-between gap-6 px-6 pt-5 pb-6">
          <div>
            <p className="text-ink-muted text-xs">Confirmation</p>
            <p className="text-ink-strong mt-0.5 font-semibold tracking-wide tabular-nums">
              {booked.confirmationNumber}
            </p>
          </div>
          <div className="text-ink-soft text-right text-xs leading-5">
            {place && <p>{place}</p>}
            {salon.phone && <p>{salon.phone}</p>}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-6 flex max-w-md flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={addToCalendar}
          className={`${buttonVariants({ variant: 'secondary', size: 'lg' })} animate-reveal [animation-delay:290ms] motion-reduce:animate-none sm:flex-1`}
        >
          Add to calendar
        </button>
        <button
          type="button"
          onClick={onBookAnother}
          className={`${buttonVariants({ variant: 'outline', size: 'lg' })} animate-reveal [animation-delay:325ms] motion-reduce:animate-none sm:flex-1`}
        >
          Book another
        </button>
      </div>
      <p className="text-ink-soft animate-reveal mx-auto mt-4 max-w-md text-sm [animation-delay:325ms] motion-reduce:animate-none">
        {booked.confirmationSent
          ? `The details are on their way to ${booked.email}.`
          : 'The salon could not email you a copy, so add it to your calendar or keep this page.'}
      </p>
    </section>
  );
}
