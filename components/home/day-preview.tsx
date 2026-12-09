import { clockLabel as label } from '@/lib/calendar/day-layout';
import { cn } from '@/lib/utils';

/*
 * The same booking from the salon's side (#210): an afternoon on the
 * calendar, drawn with the calendar's own block, hues and gold now-line
 * (components/calendar/day-grid.tsx), as a still picture. Ana's balayage is
 * the ticket above.
 */

const START = 12 * 60;
const END = 17 * 60;
/** Pixels per minute: an hour is 56px. */
const SCALE = 56 / 60;
const NOW = 14 * 60 + 40;

const STYLISTS = ['Mika', 'Jordan', 'Priya'] as const;

const HUE = {
  colour: {
    bar: 'bg-hue-orchid',
    tint: 'bg-hue-orchid/10 dark:bg-hue-orchid/14',
  },
  cuts: {
    bar: 'bg-hue-lagoon',
    tint: 'bg-hue-lagoon/10 dark:bg-hue-lagoon/14',
  },
  brows: { bar: 'bg-hue-clay', tint: 'bg-hue-clay/10 dark:bg-hue-clay/14' },
} as const;

const VISITS: {
  stylist: (typeof STYLISTS)[number];
  client: string;
  service: string;
  start: number;
  end: number;
  hue: keyof typeof HUE;
  arrived?: boolean;
  booked?: boolean;
}[] = [
  {
    stylist: 'Mika',
    client: 'Noor Haddad',
    service: 'Root touch-up',
    start: 12 * 60,
    end: 13 * 60 + 15,
    hue: 'colour',
    arrived: true,
  },
  {
    stylist: 'Mika',
    client: 'Ana Silva',
    service: 'Balayage',
    start: 14 * 60,
    end: 16 * 60 + 30,
    hue: 'colour',
    booked: true,
    arrived: true,
  },
  {
    stylist: 'Jordan',
    client: 'Dev Patel',
    service: 'Skin fade',
    start: 12 * 60 + 30,
    end: 13 * 60 + 15,
    hue: 'cuts',
    arrived: true,
  },
  {
    stylist: 'Jordan',
    client: 'Sam Ortiz',
    service: 'Beard trim',
    start: 15 * 60,
    end: 15 * 60 + 30,
    hue: 'cuts',
  },
  {
    stylist: 'Jordan',
    client: 'Theo Grant',
    service: 'Cut and finish',
    start: 16 * 60,
    end: 17 * 60,
    hue: 'cuts',
  },
  {
    stylist: 'Priya',
    client: 'Rosa Lin',
    service: 'Cut and finish',
    start: 13 * 60,
    end: 14 * 60,
    hue: 'cuts',
    arrived: true,
  },
  {
    stylist: 'Priya',
    client: 'Lee Morgan',
    service: 'Brow tint',
    start: 15 * 60 + 30,
    end: 16 * 60,
    hue: 'brows',
  },
];

const top = (minutes: number) => (minutes - START) * SCALE;

export function DayPreview() {
  const hours = Array.from(
    { length: (END - START) / 60 },
    (_, i) => START + i * 60
  );
  return (
    <figure className="min-w-0">
      <div
        role="img"
        aria-label="An afternoon on the calendar, a column for each of three stylists. Ana Silva’s balayage is on Mika’s column from 2 to 4:30 PM, and she has arrived."
        className="border-line bg-surface overflow-hidden rounded-xl border"
      >
        <div
          aria-hidden="true"
          className="border-line grid grid-cols-[3rem_repeat(3,minmax(0,1fr))] border-b"
        >
          <span />
          {STYLISTS.map(name => (
            <span
              key={name}
              className="text-ink-strong border-line border-l px-2 py-2 text-xs font-semibold"
            >
              {name}
            </span>
          ))}
        </div>
        <div
          aria-hidden="true"
          className="relative grid grid-cols-[3rem_repeat(3,minmax(0,1fr))]"
          style={{ height: (END - START) * SCALE }}
        >
          <div className="relative">
            {hours.map(hour => (
              <span
                key={hour}
                className="text-ink-muted absolute right-1.5 text-[0.6875rem] tabular-nums"
                style={{ top: top(hour) + 2 }}
              >
                {label(hour)}
              </span>
            ))}
          </div>
          {STYLISTS.map(name => (
            <div key={name} className="border-line relative border-l">
              {hours.slice(1).map(hour => (
                <span
                  key={hour}
                  className="border-line-soft absolute inset-x-0 border-t"
                  style={{ top: top(hour) }}
                />
              ))}
              {VISITS.filter(visit => visit.stylist === name).map(visit => {
                const hue = HUE[visit.hue];
                const height = (visit.end - visit.start) * SCALE - 2;
                return (
                  <span
                    key={visit.client}
                    data-example-visit={visit.booked ? 'booked' : undefined}
                    className={cn(
                      'bg-surface text-ink-strong absolute inset-x-0.5 flex flex-col overflow-hidden rounded-md text-xs leading-tight',
                      visit.booked && 'shadow-[0_0_0_1px_var(--ui-gold)]'
                    )}
                    style={{ top: top(visit.start) + 1, height }}
                  >
                    <span
                      className={cn(
                        'absolute inset-0',
                        visit.arrived ? 'bg-tint-success' : hue.tint
                      )}
                    />
                    <span
                      className={cn(
                        'absolute inset-y-0 left-0 w-[3px]',
                        hue.bar
                      )}
                    />
                    <span className="relative flex min-w-0 flex-col gap-0.5 py-1 pr-1.5 pl-2.5">
                      <span className="truncate font-semibold">
                        {visit.client}
                      </span>
                      {height > 30 && (
                        <span className="text-ink-soft truncate">
                          {visit.service}
                        </span>
                      )}
                      {height > 46 && (
                        <span className="text-ink-muted tabular-nums">
                          {label(visit.start)}–{label(visit.end)}
                        </span>
                      )}
                      {height > 62 && visit.arrived && (
                        <span className="text-ink-success flex items-center gap-1 text-[0.6875rem] font-medium">
                          <span className="bg-ink-success size-1.5 rounded-full" />
                          Arrived
                        </span>
                      )}
                    </span>
                  </span>
                );
              })}
            </div>
          ))}
          {/* The gold now-line, across the stylists' columns. */}
          <span
            className="pointer-events-none absolute inset-x-0"
            style={{ top: top(NOW) }}
          >
            <span className="bg-gold absolute right-0 left-12 h-0.5 -translate-y-1/2 shadow-[0_0_12px_color-mix(in_oklch,var(--ui-gold)_55%,transparent)]" />
            <span className="bg-gold absolute left-[2.75rem] size-2 -translate-y-1/2 rounded-full" />
          </span>
        </div>
      </div>
    </figure>
  );
}
