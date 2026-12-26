import { FirstLight } from '@/components/brand/first-light';
import { Horizon } from '@/components/brand/horizon';
import { issueLink } from '@/lib/site/links';
import {
  LANES,
  type ProgressItem,
  afterLaunch,
  beforeLaunch,
  works,
} from '@/lib/site/progress';
import { cn } from '@/lib/utils';
import { type ReactNode } from 'react';

/*
 * Where Lumina stands, drawn as its own day on the calendar: a column for
 * whoever the work is for, what's done above the gold now-line in the tint of
 * a client who has arrived, what's left before launch booked in below it, and
 * what comes later as open time. The second line is launch, with First Light
 * on its horizon. Same blocks, hues and now-line as the calendar itself
 * (components/calendar/day-grid.tsx).
 *
 * Below 1024px the columns fold into one, and each lane's name, a heading at
 * every width, shows above its own blocks.
 */

const HUE = {
  clients: {
    bar: 'bg-hue-orchid',
    tint: 'bg-hue-orchid/10 dark:bg-hue-orchid/14',
  },
  desk: {
    bar: 'bg-hue-lagoon',
    tint: 'bg-hue-lagoon/10 dark:bg-hue-lagoon/14',
  },
  owner: { bar: 'bg-hue-clay', tint: 'bg-hue-clay/10 dark:bg-hue-clay/14' },
} as const;

type Stage = 'works' | 'before' | 'after';

function Block({ item, stage }: { item: ProgressItem; stage: Stage }) {
  return (
    <li
      className={cn(
        'relative overflow-hidden rounded-md py-2.5 pr-3 pl-4 text-sm leading-6',
        stage === 'works' && 'bg-tint-success',
        stage === 'before' && HUE[item.lane].tint,
        stage === 'after' && 'border-line-strong border border-dashed'
      )}
    >
      {stage !== 'after' && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-y-0 left-0 w-[3px]',
            HUE[item.lane].bar
          )}
        />
      )}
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
      className="relative lg:grid lg:grid-cols-[11rem_repeat(3,minmax(0,1fr))]"
    >
      <div className="px-4 pt-6 lg:px-5 lg:py-5">
        <h3 className="text-ink-strong font-semibold">{title}</h3>
        <p className="text-ink-muted mt-1 text-sm leading-6">{note}</p>
      </div>
      {LANES.map(lane => (
        <div
          key={lane.id}
          className="px-4 pt-4 last:pb-6 lg:px-1.5 lg:py-5 lg:last:pb-5"
        >
          <h4 className="text-ink-soft mb-2 text-sm lg:sr-only">{lane.name}</h4>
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
        note="Tested from sign-up to check-in on every change."
        items={works}
        stage="works"
      />

      <Marker name="Now">
        <span className="bg-gold absolute inset-x-0 h-0.5 -translate-y-1/2 shadow-[0_0_12px_color-mix(in_oklch,var(--ui-gold)_55%,transparent)]" />
        <span className="bg-gold absolute left-0 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" />
      </Marker>

      <Row
        title="Before launch"
        note="What a salon would miss on its first day."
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

      <Row
        title="After launch"
        note="Planned, one at a time. No dates until there’s something to show."
        items={afterLaunch}
        stage="after"
      />
    </div>
  );
}
