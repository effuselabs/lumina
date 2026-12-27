import { FirstLight } from '@/components/brand/first-light';
import { Horizon } from '@/components/brand/horizon';
import { buttonVariants } from '@/components/ui/button-variants';
import { contrastRatio } from '@/lib/design/contrast';
import { displayFont } from '@/app/fonts/display';
import {
  material,
  motion,
  palette,
  radii,
  spacing,
  statusTheme,
  typography,
} from '@/lib/design/tokens';
import { Scissors } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ComponentSpecimens } from './component-specimens';
import { MarkSizes, SpringRace, ThemeToggle } from './live';
import { StageThreeComponents } from './stage-three-components';

export const metadata: Metadata = { title: 'Design system' };

/*
 * The reference for Lumina's look (#212). Every value is read from
 * lib/design/tokens.ts as the page renders, and every figure on it is
 * computed, so it cannot say something the app does not do.
 */

const SECTIONS = [
  ['mark', 'The mark'],
  ['colour', 'Colour'],
  ['type', 'Type'],
  ['space', 'Space and shape'],
  ['materials', 'Materials'],
  ['motion', 'Motion'],
  ['components', 'Components'],
  ['stage-three-heading', 'Overlays and choices'],
] as const;

function Section({
  id,
  title,
  lede,
  children,
}: {
  id: string;
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="scroll-mt-8">
      <Horizon className="mb-10" />
      <h2 id={id} className="text-ink-strong text-2xl font-semibold">
        {title}
      </h2>
      <p className="text-ink-soft mt-2 mb-8 max-w-prose">{lede}</p>
      {children}
    </section>
  );
}

function ratio(foreground: string, background: string): string {
  return `${contrastRatio(foreground, background).toFixed(1)}:1`;
}

const INKS = [
  ['inkStrong', 'Ink strong', 'Headings, figures, the selected thing'],
  ['ink', 'Ink', 'Body text'],
  ['inkSoft', 'Ink soft', 'Secondary text'],
  ['inkMuted', 'Ink muted', 'Labels and hints, the softest text'],
] as const;

const SURFACES = ['canvas', 'sunken', 'surface', 'raised'] as const;

const NOTICES = [
  ['success', 'Deposit received'],
  ['warning', 'Running 10 minutes behind'],
  ['error', 'Card declined'],
  ['info', 'Reminder sent'],
] as const;

/**
 * One theme's colours on that theme's own canvas, whichever theme the page
 * is in, so both can be compared side by side. Inline styles, because these
 * are the token values themselves rather than the theme's current ones.
 */
function ThemePanel({ theme }: { theme: 'dark' | 'light' }) {
  const p = palette[theme];
  const notices = statusTheme[theme];
  return (
    <div
      className="rounded-xl border p-5 sm:p-6"
      style={{ background: p.canvas, borderColor: p.line, color: p.ink }}
    >
      <h3 className="text-lg font-semibold" style={{ color: p.inkStrong }}>
        {theme === 'dark' ? 'Dark' : 'Light'}
      </h3>

      <ul className="mt-5 grid grid-cols-4 gap-2">
        {SURFACES.map(name => (
          <li key={name} className="min-w-0">
            <div
              className="h-12 rounded-md border"
              style={{ background: p[name], borderColor: p.line }}
            />
            <p className="mt-1.5 text-xs font-medium capitalize">{name}</p>
            <p className="text-xs tabular-nums" style={{ color: p.inkMuted }}>
              {p[name]}
            </p>
          </li>
        ))}
      </ul>

      <ul className="mt-6 space-y-3">
        {INKS.map(([key, name, use]) => (
          <li key={key} className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium" style={{ color: p[key] }}>
                {name}
              </p>
              <p className="text-xs" style={{ color: p.inkMuted }}>
                {use}
              </p>
            </div>
            <p className="shrink-0 text-right text-xs tabular-nums">
              {ratio(p[key], p.canvas)}
              <span className="block" style={{ color: p.inkMuted }}>
                {p[key]}
              </span>
            </p>
          </li>
        ))}
        <li className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-medium">
              <Scissors
                className="size-4 self-center"
                style={{ color: p.inkFaint }}
                aria-hidden="true"
              />
              Ink faint
            </p>
            <p className="text-xs" style={{ color: p.inkMuted }}>
              Icons and placeholders, never text
            </p>
          </div>
          <p className="shrink-0 text-right text-xs tabular-nums">
            {ratio(p.inkFaint, p.canvas)}
            <span className="block" style={{ color: p.inkMuted }}>
              {p.inkFaint}
            </span>
          </p>
        </li>
        <li className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium" style={{ color: p.gold }}>
              Gold
            </p>
            <p className="text-xs" style={{ color: p.inkMuted }}>
              The now-line and its time, nothing else in text
            </p>
          </div>
          <p className="shrink-0 text-right text-xs tabular-nums">
            {ratio(p.gold, p.canvas)}
            <span className="block" style={{ color: p.inkMuted }}>
              {p.gold}
            </span>
          </p>
        </li>
      </ul>

      <div className="mt-6 flex gap-3">
        <div
          className="h-px flex-1 self-center"
          style={{ background: p.line }}
        />
        <p className="text-xs" style={{ color: p.inkMuted }}>
          Line {p.line}, strong {p.lineStrong}
        </p>
        <div
          className="h-px flex-1 self-center"
          style={{ background: p.lineStrong }}
        />
      </div>

      <ul className="mt-6 space-y-2">
        {NOTICES.map(([kind, message]) => (
          <li
            key={kind}
            className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
            style={{
              background: notices[kind].tint,
              borderColor: notices[kind].line,
              color: notices[kind].ink,
            }}
          >
            {message}
            <span className="text-xs tabular-nums">
              {ratio(notices[kind].ink, notices[kind].tint)}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex items-center gap-4">
        <span
          className="rounded-md px-3 py-1.5 text-sm font-medium"
          style={{
            color: p.inkStrong,
            outline: `2px solid ${palette.focus[theme]}`,
            outlineOffset: '2px',
          }}
        >
          Focused
        </span>
        <p className="text-xs" style={{ color: p.inkMuted }}>
          The focus ring, {palette.focus[theme]}, with a soft halo
        </p>
      </div>
    </div>
  );
}

const FILL_STOPS = [
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['hoverTop', 'Hover top'],
  ['hoverBottom', 'Hover bottom'],
  ['pressed', 'Pressed'],
  ['border', 'Border'],
] as const;

const TYPE_SAMPLES = {
  xs: 'Reminder sent to Maya a day before',
  sm: 'Cut and colour with Ana, 90 minutes',
  base: 'Maya Chen booked Thursday at 2:30 PM',
  lg: 'Three walk-ins waiting',
  xl: 'Every chair is full on Thursday',
  '2xl': '14 appointments today',
  '3xl': 'Today',
  '4xl': '2:30 PM',
  '5xl': '$1,240',
} as const;

const TYPE_CLASS = {
  xs: 'text-xs',
  sm: 'text-sm',
  base: 'text-base',
  lg: 'text-lg',
  xl: 'text-xl',
  '2xl': 'text-2xl',
  '3xl': 'text-3xl',
  '4xl': 'text-4xl',
  '5xl': 'text-5xl',
} as const;

const RECEIPT = [
  ['Cut and colour', '185.00'],
  ['Gloss', '60.00'],
  ['Beard trim', '35.00'],
] as const;

const RADIUS_CLASS = {
  none: 'rounded-none',
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  full: 'rounded-full',
} as const;

const RADIUS_USE: Record<keyof typeof radii, string> = {
  none: 'Table cells',
  sm: 'Badges, checkboxes',
  md: 'Buttons, fields, menus',
  lg: 'Cards, dialogs',
  xl: 'Panels',
  full: 'Switches, radios',
};

const SPACE_STEPS = [1, 2, 3, 4, 6, 8, 12, 16, 24] as const;

const px = (rem: string) => `${parseFloat(rem) * 16}px`;

export default function DesignSystemPage() {
  const durations = Object.entries(motion.durationMs);
  const longest = motion.durationMs.slow;

  return (
    <div
      className={`bg-canvas text-ink relative isolate min-h-screen ${displayFont}`}
    >
      {/* The ambient light, as the dashboard has it: gold, static, at the top. */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] dark:hidden"
        style={{ backgroundImage: material.ambient.light }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-[560px] dark:block"
        style={{ backgroundImage: material.ambient.dark }}
        aria-hidden="true"
      />

      <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6 lg:px-8">
        <header className="flex items-center gap-3 py-5">
          <FirstLight size={28} />
          <p className="text-ink-strong font-semibold">Lumina</p>
          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/dashboard"
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
            >
              Dashboard
            </Link>
            <ThemeToggle />
          </div>
        </header>

        <main id="main-content">
          <div className="pt-12 pb-16 sm:pt-20">
            <h1 className="font-display text-ink-strong text-5xl font-normal sm:text-6xl">
              Design system
            </h1>
            <p className="text-ink-soft mt-5 max-w-prose text-lg">
              Every colour, size and movement Lumina uses, read from{' '}
              <code className="text-ink-strong text-base">
                lib/design/tokens.ts
              </code>{' '}
              as this page renders. If something is not here, the app should not
              be using it.
            </p>
          </div>

          <div className="lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-14">
            <nav
              aria-label="On this page"
              className="hidden lg:sticky lg:top-8 lg:block lg:self-start"
            >
              <ul className="space-y-1 pt-10">
                {SECTIONS.map(([id, title]) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="text-ink-muted hover:text-ink-strong focus-visible:outline-focus block rounded-sm py-1 text-sm transition-colors duration-(--duration-fast) focus-visible:outline-2"
                    >
                      {title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="flex min-w-0 flex-col gap-20">
              <Section
                id="mark"
                title="The mark"
                lede="First Light: a gold half-sun rising over a horizon. Below 24 px the fading horizon becomes a solid bar, so the tab icon stays crisp."
              >
                <MarkSizes />
              </Section>

              <Section
                id="colour"
                title="Colour"
                lede="Gold on ink. The surfaces are near-neutral with a trace of teal, gold is light rather than paint, and every ratio below is worked out from the token as the page renders."
              >
                <div className="grid gap-4 md:grid-cols-2">
                  <ThemePanel theme="dark" />
                  <ThemePanel theme="light" />
                </div>

                <div className="mt-10 grid gap-6 md:grid-cols-2 md:items-center">
                  <div>
                    <h3 className="text-ink-strong font-semibold">
                      The gold fill
                    </h3>
                    <p className="text-ink-soft mt-2 text-sm">
                      The primary button, the same in both themes: two stops, a
                      real border, light along the top edge. Its text is{' '}
                      {ratio(palette.fill.ink, palette.fill.bottom)} on the
                      lower stop. On the booking page every gold role turns to
                      ink.
                    </p>
                  </div>
                  <ul className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {FILL_STOPS.map(([key, name]) => (
                      <li key={key} className="min-w-0">
                        <div
                          className="border-line h-10 rounded-md border"
                          style={{ background: palette.fill[key] }}
                        />
                        <p className="text-ink mt-1.5 text-xs font-medium">
                          {name}
                        </p>
                        <p className="text-ink-muted text-xs tabular-nums">
                          {palette.fill[key]}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              </Section>

              <Section
                id="type"
                title="Type"
                lede="Inter carries the interface and every number. Fraunces appears twice in the whole product: a dashboard page's heading, and the date on a booking confirmation."
              >
                <ul>
                  {(
                    Object.keys(typography.fontSize) as Array<
                      keyof typeof typography.fontSize
                    >
                  ).map(step => (
                    <li
                      key={step}
                      className="border-line grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-4 border-b py-3"
                    >
                      <span className="text-ink-muted text-xs tabular-nums">
                        {step}, {px(typography.fontSize[step])}
                      </span>
                      <span
                        className={`text-ink-strong truncate ${TYPE_CLASS[step]}`}
                      >
                        {TYPE_SAMPLES[step]}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-12 flex flex-col gap-10 lg:flex-row lg:justify-between">
                  <div>
                    <p className="font-display text-ink-strong text-[2.5rem]/[2.75rem] font-normal">
                      Thursday, 4 December
                    </p>
                    <p className="text-ink-soft mt-3 text-sm">
                      Fraunces, one weight, 40 on 44: the confirmation date a
                      client screenshots. Never in a table, a button, a label or
                      a figure.
                    </p>
                  </div>
                  <div>
                    <table className="w-full max-w-xs text-sm">
                      <caption className="text-ink-soft mb-3 text-left">
                        Figures line up: Inter, tabular
                      </caption>
                      <tbody>
                        {RECEIPT.map(([item, amount]) => (
                          <tr key={item} className="border-line border-b">
                            <th
                              scope="row"
                              className="text-ink py-2 text-left font-normal"
                            >
                              {item}
                            </th>
                            <td className="text-ink-strong py-2 text-right tabular-nums">
                              ${amount}
                            </td>
                          </tr>
                        ))}
                        <tr>
                          <th
                            scope="row"
                            className="text-ink-strong pt-3 text-left font-semibold"
                          >
                            Total
                          </th>
                          <td className="text-ink-strong pt-3 text-right font-semibold tabular-nums">
                            $280.00
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </Section>

              <Section
                id="space"
                title="Space and shape"
                lede="A 4 px step for spacing. Corners grow with the size of the thing, so a button and the dialog around it never share a radius."
              >
                <div className="grid gap-12 md:grid-cols-2">
                  <ul className="space-y-2">
                    {SPACE_STEPS.map(step => (
                      <li
                        key={step}
                        className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4"
                      >
                        <span className="text-ink-muted text-xs tabular-nums">
                          {step}, {px(spacing[step])}
                        </span>
                        <span
                          className="bg-ink-muted block h-2 rounded-sm"
                          style={{ width: spacing[step] }}
                        />
                      </li>
                    ))}
                  </ul>
                  <ul className="grid grid-cols-3 gap-x-4 gap-y-6">
                    {(Object.keys(radii) as Array<keyof typeof radii>).map(
                      name => (
                        <li key={name}>
                          <div
                            className={`border-line-strong bg-surface-sunken size-14 border ${RADIUS_CLASS[name]}`}
                          />
                          <p className="text-ink mt-2 text-xs font-medium">
                            {name},{' '}
                            {name === 'full' ? 'round' : px(radii[name])}
                          </p>
                          <p className="text-ink-muted text-xs">
                            {RADIUS_USE[name]}
                          </p>
                        </li>
                      )
                    )}
                  </ul>
                </div>
              </Section>

              <Section
                id="materials"
                title="Materials"
                lede="A surface is one of three, never a mix. Solid holds the work, Lit floats above it for a moment, and Glass is kept for the navigation."
              >
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="bg-surface border-line rounded-lg border p-5">
                    <h3 className="text-ink-strong font-semibold">Solid</h3>
                    <p className="text-ink-soft mt-1 text-sm">
                      Cards, tables, the calendar, forms and sheets.
                    </p>
                    <div className="border-line mt-5 flex items-baseline justify-between border-t pt-3 text-sm">
                      <span className="text-ink-strong tabular-nums">
                        2:30 PM
                      </span>
                      <span className="text-ink">
                        Maya Chen, cut and colour
                      </span>
                    </div>
                  </div>
                  <div className="bg-surface-raised border-line shadow-lit rounded-lg border p-5">
                    <h3 className="text-ink-strong font-semibold">Lit</h3>
                    <p className="text-ink-soft mt-1 text-sm">
                      Menus, popovers, dialogs, toasts and the command palette.
                    </p>
                    <ul className="border-line mt-5 space-y-1 border-t pt-3 text-sm">
                      <li className="text-ink-strong">Mark as arrived</li>
                      <li className="text-ink">Reschedule</li>
                      <li className="text-ink">Cancel</li>
                    </ul>
                  </div>
                  <div className="border-line-strong rounded-lg border border-dashed p-5">
                    <h3 className="text-ink-strong font-semibold">Glass</h3>
                    <p className="text-ink-soft mt-1 text-sm">
                      The dashboard header from 1024 px, the tab bar below it,
                      and the booking summary bar. Nowhere else, so it is not
                      drawn here.
                    </p>
                    <p className="text-ink-muted mt-5 text-xs tabular-nums">
                      Canvas at {material.glass.tint * 100}%, blur{' '}
                      {material.glass.blur}, saturate {material.glass.saturate}
                    </p>
                  </div>
                </div>
              </Section>

              <Section
                id="motion"
                title="Motion"
                lede="Motion answers a press and shows what changed. Nothing loops, nothing runs longer than 240 ms except the sunrise, and under reduced motion only colour and opacity change."
              >
                <div className="grid gap-12 md:grid-cols-2">
                  <ul className="space-y-3">
                    {durations.map(([name, ms]) => (
                      <li
                        key={name}
                        className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-4"
                      >
                        <span className="text-ink-muted text-xs tabular-nums">
                          {name}, {ms} ms
                        </span>
                        <span className="bg-surface-sunken block h-2 rounded-full">
                          <span
                            className="bg-ink-muted block h-full rounded-full"
                            style={{ width: `${(ms / longest) * 100}%` }}
                          />
                        </span>
                      </li>
                    ))}
                  </ul>
                  <SpringRace />
                </div>
              </Section>

              <Section
                id="components"
                title="Components"
                lede="The primitives every screen is built from, in the state a person first meets them."
              >
                <ComponentSpecimens />
              </Section>

              <div>
                <Horizon className="mb-10" />
                <StageThreeComponents />
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
