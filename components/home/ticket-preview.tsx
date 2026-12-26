'use client';

import { TicketCard } from '@/components/booking/flow/ticket-card';
import { useState } from 'react';

/** An example booking: the same one the day below shows on Mika's column. */
const BOOKED = {
  confirmationNumber: 'MQ7B3K9XF2TQ',
  // Saturday 20 June 2026, 2:00 to 4:30 PM in Winnipeg (UTC−5).
  start: new Date('2026-06-20T19:00:00Z'),
  end: new Date('2026-06-20T21:30:00Z'),
  staffName: 'Mika',
  services: [{ id: 'balayage', name: 'Balayage', price: 185 }],
  totalPrice: 185,
};

/** The made-up salon's mark, so the band reads as somebody's. */
const EXAMPLE_LOGO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="black"/><path d="M22 45V19l20 26V19" fill="none" stroke="white" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
)}`;

/** A booking-page colour, as `bookingPresets` in lib/design/tokens.ts has it. */
export interface PresetColour {
  id: string;
  name: string;
  light: string;
  dark: string;
}

/**
 * The home page's centrepiece (#210): the ticket a client gets on booking,
 * as the booking flow draws it, with the eight colours a booking page comes
 * in to try on it. (A salon picks its own in settings, rebuilt in 5e.)
 */
export function TicketPreview({ presets }: { presets: PresetColour[] }) {
  // It opens on Rosewood: Champagne beside the gold button read as a second
  // button. The tokens are read on the server and passed in, so the whole token
  // module never ships to the browser for eight colours.
  const [preset, setPreset] = useState('rosewood');
  const colour = presets.find(each => each.id === preset) ?? presets[0];

  return (
    <figure
      aria-labelledby="example-ticket-caption"
      className="w-full max-w-md justify-self-start lg:justify-self-end"
    >
      <TicketCard
        headingId="example-ticket"
        booked={BOOKED}
        salon={{
          name: 'Northside Hair',
          timezone: 'America/Winnipeg',
          currency: 'CAD',
          city: 'Winnipeg',
          logo: EXAMPLE_LOGO,
          preset,
          band: { light: colour.light, dark: colour.dark },
        }}
      />
      <fieldset className="mt-6">
        <legend className="text-ink-soft text-sm">
          A booking page comes in eight colours:{' '}
          <span className="text-ink-strong font-medium">{colour.name}</span>
        </legend>
        <div className="mt-2 -ml-2 grid max-w-88 grid-cols-8">
          {presets.map(({ id, ...each }) => (
            <label
              key={id}
              className="has-[:focus-visible]:outline-focus relative grid h-11 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
            >
              <input
                type="radio"
                name="booking-colour"
                value={id}
                checked={preset === id}
                onChange={() => setPreset(id)}
                className="peer sr-only"
              />
              <span className="sr-only">{each.name}</span>
              <span
                aria-hidden="true"
                className="border-line-strong peer-checked:ring-ink-strong ring-offset-canvas size-7 rounded-full border bg-(--salon-band-light) ring-offset-2 forced-color-adjust-none peer-checked:ring-2 dark:bg-(--salon-band-dark)"
                style={
                  {
                    '--salon-band-light': each.light,
                    '--salon-band-dark': each.dark,
                  } as React.CSSProperties
                }
              />
            </label>
          ))}
        </div>
      </fieldset>
      <figcaption
        id="example-ticket-caption"
        className="text-ink-muted mt-3 text-xs"
      >
        An example: Northside Hair and its client are made up.
      </figcaption>
    </figure>
  );
}
