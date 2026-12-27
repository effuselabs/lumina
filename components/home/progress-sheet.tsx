import { FirstLight } from '@/components/brand/first-light';
import { Horizon } from '@/components/brand/horizon';
import { issueLink } from '@/lib/site/links';
import {
  LANES,
  type ProgressItem,
  beforeLaunch,
  works,
} from '@/lib/site/progress';
import { cn } from '@/lib/utils';
import { type ReactNode } from 'react';

/*
 * Where Lumina stands, drawn as its own day on the calendar: a column for
 * whoever the work is for, what's done above the gold now-line in the tint of
 * a client who has arrived and with a check, and what's left before launch
 * below it with its lane's hue. Done has to look at least as strong as
 * unfinished, in the light theme too. The day ends at launch, with First Light
 * on its horizon; what is planned after that has its own section
 * (planned-features.tsx). Same blocks, hues and now-line as the calendar itself
 * (components/calendar/day-grid.tsx).
 *
 * Below 1024px the gutter's titles move above their row. Below 768px the
 * columns fold into one: each lane's name, a heading at every width, shows
 * above its own blocks, and what works is a short list of names, so a phone
 * reaches what's left without scrolling through what isn't.
 */

const HUE = {
  clients: 'bg-hue-orchid',
  desk: 'bg-hue-lagoon',
  owner: 'bg-hue-clay',
} as const;

function Check() {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      className="text-ink-success mt-1 size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 8.5l3.25 3.25L13 5" />
    </svg>
  );
}

type Stage = 'works' | 'before';

function Block({ item, stage }: { item: ProgressItem; stage: Stage }) {
  if (stage === 'works') {
    return (
      <li className="bg-tint-success flex gap-2 rounded-md px-3 py-1.5 text-sm leading-6 md:py-2.5">
        <Check />
        <div>
          <p className="text-ink-strong font-semibold">{item.title}</p>
          <p className="text-ink-soft max-md:hidden">{item.detail}</p>
        </div>
      </li>
    );
  }
  return (
    <li className="border-line relative overflow-hidden rounded-md border py-2.5 pr-3 pl-4 text-sm leading-6">
      <span
        aria-hidden="true"
        className={cn('absolute inset-y-0 left-0 w-[3px]', HUE[item.lane])}
      />
      <p className="text-ink-strong font-semibold">
        {item.issue ? (
          <a
            href={issueLink(item.issue)}
            className="decoration-ink-muted focus-visible:outline-focus rounded-sm underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {item.title}
          </a>
        ) : (
          item.title
        )}
      </p>
      <p className="text-ink-soft">{item.detail}</p>
    </li>
  );
}

function Row({
  title,
  note,
  items,
  stage,
}: {
  title: string;
  note: string;
  items: ProgressItem[];
  stage: Stage;
}) {
  return (
    <section
      aria-label={title}
      data-progress={stage}
      className="relative pb-6 md:grid md:grid-cols-3 md:px-2.5 lg:grid-cols-[11rem_repeat(3,minmax(0,1fr))] lg:px-0 lg:pb-0"
    >
      <div className="px-4 pt-6 pb-1 md:col-span-3 md:px-1.5 lg:col-span-1 lg:px-5 lg:py-5">
        <h3 className="text-ink-strong text-lg font-semibold">{title}</h3>
        <p className="text-ink-muted mt-1 text-sm leading-6">{note}</p>
      </div>
      {LANES.map(lane => (
        <div
          key={lane.id}
          className={cn(
            'px-4 md:px-1.5 md:pt-4 lg:py-5',
            stage === 'works' ? 'pt-1.5' : 'pt-4'
          )}
        >
          <h4
            className={cn(
              'text-ink-soft mb-2 text-sm lg:sr-only',
              stage === 'works' && 'max-md:sr-only'
            )}
          >
            {lane.name}
          </h4>
          <ul className="space-y-1.5">
            {items
              .filter(item => item.lane === lane.id)
              .map(item => (
                <Block key={item.title} item={item} stage={stage} />
              ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** A line across the sheet, its name in the gutter where the hours would be. */
function Marker({ name, children }: { name: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 px-4 lg:gap-0 lg:px-0">
      <p className="text-ink-strong shrink-0 text-sm font-semibold lg:w-44 lg:px-5">
        {name}
      </p>
      <div aria-hidden="true" className="relative min-w-0 flex-1">
        {children}
      </div>
    </div>
  );
}

export function ProgressSheet() {
  return (
    <div className="border-line bg-surface relative overflow-hidden rounded-xl border">
      {/* The columns' rules, unbroken from top to bottom. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 hidden lg:grid lg:grid-cols-[11rem_repeat(3,minmax(0,1fr))]"
      >
        <span />
        {LANES.map(lane => (
          <span key={lane.id} className="border-line border-l" />
        ))}
      </div>
      <div
        aria-hidden="true"
        className="border-line hidden border-b lg:grid lg:grid-cols-[11rem_repeat(3,minmax(0,1fr))]"
      >
        <span />
        {LANES.map(lane => (
          <span
            key={lane.id}
            className="text-ink-strong px-3 py-3 text-sm font-semibold"
          >
            {lane.name}
          </span>
        ))}
      </div>

      <Row
        title="Works today"
        note="Built, and tested automatically on every change."
        items={works}
        stage="works"
      />

      <Marker name="Now">
        <span className="bg-gold absolute inset-x-0 h-0.5 -translate-y-1/2 shadow-[0_0_12px_color-mix(in_oklch,var(--ui-gold)_55%,transparent)]" />
        <span className="bg-gold absolute left-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" />
      </Marker>

      <Row
        title="Before launch"
        note="What has to be finished before any salon can sign up."
        items={beforeLaunch}
        stage="before"
      />

      <Marker name="Launch">
        <Horizon className="text-ink-strong" />
        {/* The mark's sun alone, on the long horizon instead of its own. */}
        <FirstLight
          size={56}
          className="absolute -top-[37px] left-1/2 -translate-x-1/2 text-transparent"
        />
      </Marker>

      <p className="text-ink-soft px-4 pt-7 pb-5 text-center text-sm leading-6 lg:pl-44">
        <a
          href="#planned"
          className="text-ink-strong focus-visible:outline-focus rounded-sm underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          What’s planned after that
        </a>
      </p>
    </div>
  );
}
