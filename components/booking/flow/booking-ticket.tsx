'use client';

import { buttonVariants } from '@/components/ui/button-variants';
import { formatDay, formatTimeRange } from '@/lib/booking/booking-format';
import { saveToCalendar } from '@/lib/booking/calendar-file';
import type { Booked } from '@/lib/booking/public-booking-client';
import { useEffect, useRef } from 'react';
import type { Salon } from './booking-flow';
import { TicketCard } from './ticket-card';

interface BookingTicketProps {
  booked: Booked;
  salon: Salon;
  onBookAnother: () => void;
}

/**
 * The booking, kept: what the summary bar becomes once the server confirms
 * (docs/visual-language.md, "Signature moments", 2): the ticket
 * (`ticket-card.tsx`), then Add to calendar and Book another. The check draws
 * over 200 ms from 160 ms, the actions arrive 35 ms apart, and everything is
 * still by 450 ms; under reduced motion the ticket fades in over 120 ms and
 * nothing moves.
 */
export function BookingTicket({
  booked,
  salon,
  onBookAnother,
}: BookingTicketProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const day = formatDay(booked.start, salon.timezone);
  const when = formatTimeRange(booked.start, booked.end, salon.timezone);
  const place = [salon.address, salon.city].filter(Boolean).join(', ');

  const addToCalendar = () =>
    saveToCalendar({
      uid: `${booked.confirmationNumber}@lumina`,
      start: booked.start,
      end: booked.end,
      title: `${booked.services.map(service => service.name).join(' and ')} at ${salon.name}`,
      location: place || undefined,
      description: `With ${booked.staffName}. Confirmation ${booked.confirmationNumber}.`,
    });

  return (
    <section aria-labelledby="ticket-heading">
      <p role="status" className="sr-only">
        Booked for {day}, {when}.
      </p>
      <TicketCard
        booked={booked}
        salon={salon}
        headingId="ticket-heading"
        headingRef={heading}
      />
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
          : 'The salon couldn’t email you a copy, so add it to your calendar or keep this page.'}
        {booked.managePath && (
          <>
            {' '}
            <a
              href={booked.managePath}
              className="text-ink-strong decoration-line-strong hover:decoration-ink-strong underline underline-offset-4"
            >
              Change or cancel
            </a>
          </>
        )}
      </p>
    </section>
  );
}
