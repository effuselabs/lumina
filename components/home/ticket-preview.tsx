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
  // The tokens are read on the server and passed in, so the whole token
  // module never ships to the browser for eight colours.
  const [preset, setPreset] = useState(presets[0].id);
  const colour = presets.find(each => each.id === preset) ?? presets[0];

  return (
    <figure className="w-full max-w-md justify-self-center lg:justify-self-end">
      <TicketCard
        headingId="example-ticket"
        booked={BOOKED}
        salon={{
          name: 'Northside Hair',
          timezone: 'America/Winnipeg',
          currency: 'CAD',
          city: 'Winnipeg',
          preset,
          band: { light: colour.light, dark: colour.dark },
        }}
      />
      <fieldset className="mt-6">
        <legend className="text-ink-soft text-sm">
          A booking page comes in eight colours:{' '}
          <span className="text-ink-strong font-medium">{colour.name}</span>
        </legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {presets.map(({ id, ...each }) => (
            <label
              key={id}
              className="has-[:focus-visible]:outline-focus relative grid size-9 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"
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
                className="border-line-strong peer-checked:ring-ink-strong ring-offset-canvas size-7 rounded-full border bg-(--salon-band-light) ring-offset-2 peer-checked:ring-2 dark:bg-(--salon-band-dark)"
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
      <figcaption className="text-ink-muted mt-4 text-xs">
        An example: Northside Hair and its client are made up.
      </figcaption>
    </figure>
  );
}
