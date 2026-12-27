import { issueLink, siteLinks } from '@/lib/site/links';
import {
  type PlannedFeature,
  SUBJECTS,
  type Size,
  type Subject,
  type When,
  planned,
} from '@/lib/site/progress';
import { cn } from '@/lib/utils';

/*
 * What is planned once Lumina is in use, and how big each piece is. A row for
 * each subject an owner would look for, and a column for when: next, or later.
 *
 * Size is drawn the way the calendar draws it. Each feature has a block in its
 * subject's hue, and a bigger job is a longer block; the word beside it says
 * the same. What waits until later is an outline, like time nobody has booked.
 *
 * Below 768px the two columns fold into one, and each subject names its own
 * Next and Later.
 */

const COLUMNS: { when: When; name: string; note: string }[] = [
  {
    when: 'next',
    name: 'Next',
    note: 'Starts once the first salons use Lumina every day. What they ask for goes first.',
  },
  {
    when: 'later',
    name: 'Later',
    note: 'Waits until salons are paying for Lumina.',
  },
];

const HUE: Record<Subject, { fill: string; outline: string }> = {
  booking: { fill: 'bg-hue-lagoon', outline: 'border-hue-lagoon' },
  money: { fill: 'bg-hue-clay', outline: 'border-hue-clay' },
  clients: { fill: 'bg-hue-orchid', outline: 'border-hue-orchid' },
  team: { fill: 'bg-hue-jade', outline: 'border-hue-jade' },
  tools: { fill: 'bg-hue-iris', outline: 'border-hue-iris' },
};

const SIZE: Record<Size, { name: string; block: string }> = {
  small: { name: 'Small', block: 'h-4' },
  medium: { name: 'Medium', block: 'h-9' },
  large: { name: 'Large', block: 'h-full' },
};

function Feature({ feature }: { feature: PlannedFeature }) {
  const { subject, when, size, title, detail, after, issue } = feature;
  return (
    <li className="grid grid-cols-[0.625rem_minmax(0,1fr)] gap-x-3 text-sm leading-6">
      <span
        aria-hidden="true"
        className={cn(
          'mt-1 rounded-sm',
          SIZE[size].block,
          when === 'next'
            ? HUE[subject].fill
            : cn('border border-dashed', HUE[subject].outline)
        )}
      />
      <div>
        <p className="text-ink-strong font-semibold">
          {issue ? (
            <a
              href={issueLink(issue)}
              className="decoration-ink-muted focus-visible:outline-focus rounded-sm underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              {title}
            </a>
          ) : (
            title
          )}
        </p>
        <p className="text-ink-soft">{detail}</p>
        <p className="text-ink-muted">
          {SIZE[size].name}
          {after && `, after ${after}`}
        </p>
      </div>
    </li>
  );
}

const GRID =
  'md:grid md:grid-cols-2 lg:grid-cols-[11rem_repeat(2,minmax(0,1fr))]';

export function PlannedFeatures() {
  return (
    <>
      <div className="border-line bg-surface overflow-hidden rounded-xl border">
        <div className={GRID}>
          <span className="max-lg:hidden" />
          {COLUMNS.map(({ when, name, note }) => (
            <div
              key={when}
              className="lg:border-line px-4 pt-5 max-md:last:pb-1 md:px-5 md:pb-5 lg:border-l"
            >
              <p className="text-ink-strong text-lg font-semibold">{name}</p>
              <p className="text-ink-muted mt-1 max-w-[24rem] text-sm leading-6">
                {note}
              </p>
            </div>
          ))}
        </div>
        {SUBJECTS.map(subject => (
          <section
            key={subject.id}
            aria-labelledby={`planned-${subject.id}`}
            data-planned={subject.id}
            className={cn('border-line border-t max-md:mt-4', GRID)}
          >
            <h3
              id={`planned-${subject.id}`}
              className="text-ink-strong px-4 pt-6 text-lg leading-7 font-semibold md:col-span-2 md:px-5 lg:col-span-1 lg:py-6"
            >
              {subject.name}
            </h3>
            {COLUMNS.map(({ when, name }) => (
              <div
                key={when}
                className="lg:border-line px-4 pt-4 max-md:last:pb-4 md:px-5 md:pb-6 lg:border-l lg:pt-6"
              >
                <h4 className="text-ink-soft mb-3 text-sm md:sr-only">
                  {name}
                </h4>
                <ul className="space-y-5">
                  {planned
                    .filter(
                      feature =>
                        feature.subject === subject.id && feature.when === when
                    )
                    .map(feature => (
                      <Feature key={feature.title} feature={feature} />
                    ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
      </div>
      <p className="text-ink-soft mt-6 max-w-[40rem] leading-7">
        Not planned: payroll, loyalty points, a marketplace of salons, or an app
        to download from a store. The{' '}
        <a
          href={siteLinks.features}
          className="text-ink-strong focus-visible:outline-focus rounded-sm underline decoration-1 underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          full scope of each one
        </a>
        , and the order we’d build them in, are in the plan on GitHub.
      </p>
    </>
  );
}
