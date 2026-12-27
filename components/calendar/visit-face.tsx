import { clsx } from 'clsx';
import { Check } from 'lucide-react';

/**
 * How a visit is drawn (docs/visual-language.md, "Calendar"): the calendar's
 * own block, and the home page's picture of one, which had drifted apart
 * while each drew its own (#252). No 'use client': the home page draws it on
 * the server.
 */

/** A category's colour, as the bar down a visit's side and its tint. */
export const HUE = {
  rose: { bar: 'bg-hue-rose', tint: 'bg-hue-rose/10 dark:bg-hue-rose/14' },
  clay: { bar: 'bg-hue-clay', tint: 'bg-hue-clay/10 dark:bg-hue-clay/14' },
  sage: { bar: 'bg-hue-sage', tint: 'bg-hue-sage/10 dark:bg-hue-sage/14' },
  jade: { bar: 'bg-hue-jade', tint: 'bg-hue-jade/10 dark:bg-hue-jade/14' },
  lagoon: {
    bar: 'bg-hue-lagoon',
    tint: 'bg-hue-lagoon/10 dark:bg-hue-lagoon/14',
  },
  sky: { bar: 'bg-hue-sky', tint: 'bg-hue-sky/10 dark:bg-hue-sky/14' },
  iris: { bar: 'bg-hue-iris', tint: 'bg-hue-iris/10 dark:bg-hue-iris/14' },
  orchid: {
    bar: 'bg-hue-orchid',
    tint: 'bg-hue-orchid/10 dark:bg-hue-orchid/14',
  },
} as const;

export type Hue = (typeof HUE)[keyof typeof HUE];

/** What a finished visit has instead of its tint: an outline. */
const DONE = 'border-line-strong rounded-md border';

/** The box the face fills; whoever draws it says where it goes. */
export const VISIT_BOX =
  'bg-surface text-ink-strong absolute flex flex-col overflow-hidden rounded-md text-xs leading-tight';

export function VisitFace({
  name,
  services,
  time,
  stylist,
  hue,
  state,
  height,
  narrow = false,
  sweep = false,
}: {
  name: string;
  services: string;
  time: string;
  /** Said to a screen reader, where the column doesn't say it. */
  stylist?: string;
  hue: Hue;
  state: 'booked' | 'arrived' | 'done' | 'no-show';
  /** In pixels: a short visit has no room for every line. */
  height: number;
  /** Beside another visit there is room for the name or the word, not both. */
  narrow?: boolean;
  /** Just checked in: the tint sweeps across once. */
  sweep?: boolean;
}) {
  const finished = state === 'done' || state === 'no-show';
  return (
    <>
      {/* The tint on a solid base, so the rules and shading stay behind.
          A finished visit gives its tint up instead of fading: faded words
          fell to 2.4:1 (#279). High-contrast themes drop the tint, so there
          the box has an edge. */}
      <span
        aria-hidden="true"
        className={clsx(
          'absolute inset-0',
          finished ? DONE : [hue.tint, 'rounded-md forced-colors:border']
        )}
      />
      {/* Checked in: the success tint sweeps across, under the words. */}
      {state === 'arrived' && (
        <span
          aria-hidden="true"
          className={clsx(
            'bg-tint-success absolute inset-0 origin-left',
            sweep && 'animate-sweep motion-reduce:animate-none'
          )}
        />
      )}
      <span
        aria-hidden="true"
        data-hue-bar
        className={clsx(
          'absolute inset-y-0 left-0 w-[3px] forced-color-adjust-none',
          hue.bar
        )}
      />
      <span
        className={clsx(
          'relative flex min-w-0 flex-col pr-1.5 pl-2.5',
          // Two lines and their gap need 40px.
          height > 30 && height < 40 ? 'py-0.5' : 'gap-0.5 py-1'
        )}
      >
        <span className="flex items-center gap-1.5">
          <span
            className={clsx(
              'truncate',
              finished ? 'text-ink-soft font-medium' : 'font-semibold',
              state === 'no-show' && 'line-through'
            )}
          >
            {name}
          </span>
          {state === 'arrived' && (
            <span className="text-ink-success ml-auto flex shrink-0 items-center gap-1 text-[0.6875rem] font-medium">
              <span
                aria-hidden="true"
                className="bg-ink-success size-1.5 rounded-full"
              />
              <span className={clsx(narrow && 'sr-only')}>Arrived</span>
            </span>
          )}
          {finished && (
            <span className="text-ink-soft ml-auto flex shrink-0 items-center gap-0.5 text-[0.6875rem] font-medium">
              {state === 'done' && (
                <Check className="size-3" aria-hidden="true" />
              )}
              <span className={clsx(narrow && 'sr-only')}>
                {state === 'done' ? 'Done' : 'No-show'}
              </span>
            </span>
          )}
        </span>
        {/* What a short block has no room to show is still read out, so
            the button's name is its words in the order they are seen
            (axe's label-content-name-mismatch: a separate aria-label read
            "9:00 AM to 10:00 AM" where the block said "9:00 AM–10:00 AM"). */}
        <span className={height > 30 ? 'text-ink-soft truncate' : 'sr-only'}>
          <span className="sr-only">, </span>
          {services}
        </span>
        <span
          className={
            height > 54 ? 'text-ink-muted truncate tabular-nums' : 'sr-only'
          }
        >
          <span className="sr-only">, </span>
          {time}
        </span>
        {stylist && <span className="sr-only">, with {stylist}</span>}
      </span>
    </>
  );
}

/**
 * The gold now-line (signature moment 1): 2px of gold with its glow, a dot
 * and the time at the gutter, which says it where gold on white is too faint
 * to (#252). Apart from the primary button, the only gold on the screen, so
 * "now" reads from across the salon.
 */
export function NowLine({ top, label }: { top: number; label: string }) {
  return (
    <div
      aria-hidden="true"
      data-now-line
      className="pointer-events-none absolute right-0 left-0 z-[15]"
      style={{ top }}
    >
      <div className="bg-gold absolute right-0 left-14 h-0.5 -translate-y-1/2 shadow-[0_0_12px_color-mix(in_oklch,var(--ui-gold)_55%,transparent)]" />
      <div className="bg-gold absolute left-[3.25rem] size-2 -translate-y-1/2 rounded-full" />
      <span className="text-ink-gold bg-surface absolute left-0 w-13 -translate-y-1/2 pr-1 text-right text-[0.6875rem] font-semibold tracking-tight whitespace-nowrap tabular-nums">
        {label}
      </span>
    </div>
  );
}
