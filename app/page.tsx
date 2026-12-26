import { FirstLight } from '@/components/brand/first-light';
import { DayPreview } from '@/components/home/day-preview';
import { ProgressSheet } from '@/components/home/progress-sheet';
import { ThemeSwitch } from '@/components/home/theme-switch';
import { TicketPreview } from '@/components/home/ticket-preview';
import { buttonVariants } from '@/components/ui/button-variants';
import { isOpenSignupEnabled } from '@/lib/auth/signup-policy';
import { bookingPresets } from '@/lib/design/tokens';
import { siteLinks } from '@/lib/site/links';
import type { Metadata } from 'next';
import Link from 'next/link';
import { displayFont } from './fonts/display';

/*
 * Drawn per request, because whether to offer an account or early access is
 * this deployment's ALLOW_PUBLIC_SIGNUP, read when it runs. A page built once
 * would keep the answer from wherever the image was built.
 */
export const dynamic = 'force-dynamic';

const PUBLIC_SITE = 'https://uselumina.app';

/*
 * Only the real site is Lumina's page in a search engine. Staging draws the
 * same one, and so does every copy a salon runs for itself.
 */
export const metadata: Metadata =
  process.env.NEXT_PUBLIC_APP_URL === PUBLIC_SITE
    ? { alternates: { canonical: '/' } }
    : { robots: { index: false, follow: true } };

/** The eight booking-page colours, Champagne first, for the example ticket. */
const PRESETS = Object.entries(bookingPresets).map(([id, preset]) => ({
  id,
  name: preset.name,
  light: preset.light,
  dark: preset.dark,
}));

/** What the calendar does, said the way a salon would ask about it. */
const AT_THE_SALON = [
  {
    term: 'Moves that can’t double-book',
    detail:
      'Drag a visit to another time or stylist. If they’re taken, it goes back and says why; if not, Undo is right there.',
  },
  {
    term: 'Phone-ins without leaving the calendar',
    detail:
      'Client, service, stylist and time in one sheet, with a sentence at the end to read back down the phone.',
  },
  {
    term: 'A day of their own for stylists',
    detail:
      'Their clients, their gaps and their new bookings. The salon’s takings stay with the owner unless they share them.',
  },
];

const textLink =
  'text-ink-strong decoration-1 underline underline-offset-4 hover:decoration-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';
const title =
  'font-display text-ink-strong text-[2rem] leading-[1.15] text-balance sm:text-[2.5rem]';

/** Early access while accounts are by invitation; an account once they're open. */
function MainAction({ size }: { size: 'sm' | 'lg' }) {
  const look = buttonVariants(
    size === 'sm' ? { variant: 'outline', size } : { size }
  );
  return isOpenSignupEnabled() ? (
    <Link href="/auth/signup" className={look}>
      Get started
    </Link>
  ) : (
    <a href={siteLinks.earlyAccess} className={look}>
      {size === 'sm' ? 'Early access' : 'Ask about early access'}
    </a>
  );
}

/**
 * The home page (#210, #243): one booking seen from both sides, then where
 * Lumina itself stands, drawn as a day on its own calendar, and who builds
 * it. Every claim on it is true of the code in this repository; the status
 * comes from lib/site/progress.ts.
 */
export default function HomePage() {
  return (
    <div data-home className={`bg-canvas text-ink min-h-screen ${displayFont}`}>
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link
          href="/"
          className="focus-visible:outline-focus flex items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <FirstLight size={28} />
          <span className="text-ink-strong text-lg font-semibold tracking-tight">
            Lumina
          </span>
        </Link>
        {/* Sign in at every width: an owner on a phone needs it too (#209). */}
        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/auth/signin"
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            Sign in
          </Link>
          <MainAction size="sm" />
          <ThemeSwitch />
        </nav>
      </header>

      <section
        aria-labelledby="home-title"
        className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-14 px-5 pt-10 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:pt-14 lg:pb-28"
      >
        <div>
          <h1
            id="home-title"
            className="font-display text-ink-strong text-[2.875rem] leading-[1.04] tracking-[-0.01em] text-balance sm:text-[4rem] xl:text-[4.25rem]"
          >
            A client books. It lands in your stylist’s column.
          </h1>
          <p className="text-ink-soft mt-7 max-w-[34rem] text-lg leading-8">
            Lumina is booking, calendar and front-desk software for salons and
            barbershops. It’s open source, so a salon can own it instead of
            renting it.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <MainAction size="lg" />
            <a href="#where-it-stands" className={textLink}>
              See what works today
            </a>
          </div>
          <p className="text-ink-muted mt-6 text-sm leading-6">
            In pre-release: not ready for a salon’s real clients yet.
          </p>
        </div>
        <TicketPreview presets={PRESETS} />
      </section>

      <section aria-labelledby="at-the-salon" className="border-line border-t">
        <div className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-10 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:py-28">
          <div>
            <h2 id="at-the-salon" className={title}>
              The same booking, at the salon
            </h2>
            <p className="text-ink-soft mt-4 max-w-[34rem] leading-7">
              Ana’s balayage is in Mika’s column at 2 PM, and she has just been
              checked in. The gold line is now.
            </p>
            <div className="mt-8">
              <DayPreview />
            </div>
          </div>
          <dl className="space-y-8">
            {AT_THE_SALON.map(({ term, detail }) => (
              <div key={term}>
                <dt className="text-ink-strong font-semibold">{term}</dt>
                <dd className="text-ink-soft mt-1.5 max-w-[34rem] leading-7">
                  {detail}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section
        aria-labelledby="where-it-stands"
        className="border-line border-t"
      >
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <h2 id="where-it-stands" className={title}>
            What works, and what’s next
          </h2>
          <p className="text-ink-soft mt-4 max-w-[40rem] leading-7">
            Lumina’s own day, on its own calendar. Above the gold line is done
            and running; below it is what’s left, each linked to where the work
            is tracked.{' '}
            <a href={siteLinks.plan} className={textLink}>
              The full plan
            </a>{' '}
            is public too.
          </p>
          <div className="mt-10">
            <ProgressSheet />
          </div>
        </div>
      </section>

      <section aria-labelledby="ways-to-run" className="border-line border-t">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <h2 id="ways-to-run" className={title}>
            Run it yourself, or have us run it
          </h2>
          <div className="mt-10 grid gap-x-16 gap-y-10 md:grid-cols-2">
            <div>
              <h3 className="text-ink-strong font-semibold">On your own</h3>
              <p className="text-ink-soft mt-1.5 max-w-[34rem] leading-7">
                Free, under the AGPL. Your bookings and client list sit in a
                database you control, and nobody can raise the price or switch
                it off. Today that suits someone comfortable with a server; the{' '}
                <a href={siteLinks.quickStart} className={textLink}>
                  quick start
                </a>{' '}
                gets it going on your own machine.
              </p>
            </div>
            <div>
              <h3 className="text-ink-strong font-semibold">
                With Effuse Labs
              </h3>
              <p className="text-ink-soft mt-1.5 max-w-[34rem] leading-7">
                <a href={siteLinks.effuseLabs} className={textLink}>
                  Effuse Labs
                </a>
                , in Winnipeg, builds Lumina and{' '}
                <a href={siteLinks.hosting} className={textLink}>
                  hosts open-source software for small businesses
                </a>
                . Paid hosting and support for Lumina is planned, not offered
                yet.{' '}
                <a href={siteLinks.earlyAccess} className={textLink}>
                  Tell us about your salon
                </a>{' '}
                and we’ll write when early access opens.
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-line border-t">
        <div className="text-ink-soft mx-auto flex max-w-6xl flex-col gap-4 px-5 py-10 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p className="flex items-center gap-2">
            <FirstLight size={18} />
            <span>
              Lumina, by{' '}
              <a href={siteLinks.effuseLabs} className={textLink}>
                Effuse Labs
              </a>
              . Licensed under the AGPL.
            </span>
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {[
              { name: 'Source', href: siteLinks.source },
              { name: 'The plan', href: siteLinks.plan },
              { name: 'Contact', href: siteLinks.earlyAccess },
            ].map(({ name, href }) => (
              <li key={name}>
                <a
                  href={href}
                  className="hover:text-ink-strong underline-offset-4 hover:underline"
                >
                  {name}
                </a>
              </li>
            ))}
            <li>
              <Link
                href="/auth/signin"
                className="hover:text-ink-strong underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </li>
          </ul>
        </div>
      </footer>
    </div>
  );
}
