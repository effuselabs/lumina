import { FirstLight } from '@/components/brand/first-light';
import { DayPreview } from '@/components/home/day-preview';
import { PlannedFeatures } from '@/components/home/planned-features';
import { ProgressSheet } from '@/components/home/progress-sheet';
import { ThemeSwitch } from '@/components/home/theme-switch';
import { TicketPreview } from '@/components/home/ticket-preview';
import { buttonVariants } from '@/components/ui/button-variants';
import { isOpenSignupEnabled } from '@/lib/auth/signup-policy';
import { bookingPresets } from '@/lib/design/tokens';
import { siteLinks } from '@/lib/site/links';
import { isSiteOnly } from '@/lib/site/site-only';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { displayFont } from './fonts/display';

/*
 * Drawn per request, because whether to offer an account or early access is
 * this deployment's ALLOW_PUBLIC_SIGNUP and SITE_ONLY, read when it runs. A page built once
 * would keep the answer from wherever the image was built.
 */
export const dynamic = 'force-dynamic';

const PUBLIC_SITE = 'https://uselumina.app';

/*
 * Only the real site is Lumina's page in a search engine. Staging draws the
 * same one, and so does every copy a salon runs for itself. It goes by the
 * address the page was asked for: NEXT_PUBLIC_APP_URL is fixed when the image
 * is built, so one built for staging would stay hidden in production.
 */
export async function generateMetadata(): Promise<Metadata> {
  const host = (await headers()).get('host');
  return host === new URL(PUBLIC_SITE).host
    ? { alternates: { canonical: PUBLIC_SITE } }
    : { robots: { index: false, follow: true } };
}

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
    term: 'Move an appointment without double-booking',
    detail:
      'Drag it to another time or stylist. If that time is taken, it goes back and tells you why. If it isn’t, you can still undo it.',
  },
  {
    term: 'Take a call without leaving the calendar',
    detail:
      'Client, service, stylist and time on one sheet, ending in a sentence to read back over the phone.',
  },
  {
    term: 'Stylists see their own day',
    detail:
      'Their clients, their open times and their new bookings. They see the salon’s sales only if the owner turns that on.',
  },
];

const textLink =
  'text-ink-strong decoration-1 underline underline-offset-4 hover:decoration-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';
const footerLink =
  'hover:text-ink-strong inline-flex min-h-11 items-center underline-offset-4 hover:underline';
const title =
  'font-display text-ink-strong scroll-mt-8 text-[2rem] leading-[1.15] text-balance sm:text-[2.5rem]';
const lead = 'text-ink-soft mt-4 max-w-[40rem] leading-7';

/**
 * What an owner would want to know before asking for it. An answer that
 * commits Lumina to something (a price, where hosted records are kept) is
 * Jeremy's to make first.
 */
const QUESTIONS: { question: string; answer: ReactNode }[] = [
  {
    question: 'What does it cost?',
    answer:
      'The software is free. If you run it yourself, you pay for the server it sits on. We plan to offer hosting and support for a fee, and haven’t set a price yet.',
  },
  {
    question: 'Can we rely on it today?',
    answer:
      'Not yet. Keep the system you have until everything under “Before launch” is done.',
  },
  {
    question: 'How would we get it?',
    answer: (
      <>
        Today, by running it yourself. That takes someone comfortable with a
        server, and the{' '}
        <a href={siteLinks.quickStart} className={textLink}>
          quick start
        </a>{' '}
        is written for them. Later, we plan to host it for you:{' '}
        <a href={siteLinks.hosting} className={textLink}>
          hosting open-source software for small businesses
        </a>{' '}
        is what Effuse Labs does.
      </>
    ),
  },
  {
    question: 'Can we bring our client list?',
    answer:
      'Yes. Export it from the system you use now as a CSV file, and see who will be added before anything is saved. If you leave, you can take everything with you the same way: clients, visits, sales and services, in files a spreadsheet opens.',
  },
  {
    question: 'Does it take payments?',
    answer:
      'No. Keep the card machine you have. Lumina records how each client paid, with tax and tips. Bringing payments in from Square, so nobody types them twice, is planned.',
  },
  {
    question: 'Where are our clients’ details kept?',
    answer:
      'If you run it yourself, on your own server. Effuse Labs has no access to them.',
  },
  {
    question: 'What if Effuse Labs stops working on it?',
    answer:
      'The code is public under the AGPL, an open-source licence. You, or anyone you hire, can keep running it and changing it.',
  },
];

/** An account can be made here: sign-up is open, and there is an app behind. */
const offersAccounts = () => isOpenSignupEnabled() && !isSiteOnly();

/** Early access while accounts are by invitation; an account once they're open. */
function MainAction({ place }: { place: 'header' | 'page' }) {
  // The header's steps aside on a phone, where the page's own is in view.
  const look =
    place === 'header'
      ? buttonVariants({
          variant: 'outline',
          className: 'min-h-11 max-sm:hidden',
        })
      : buttonVariants({ size: 'lg' });
  return offersAccounts() ? (
    <Link href="/auth/signup" className={look}>
      Get started
    </Link>
  ) : (
    <a href={siteLinks.earlyAccess} className={look}>
      Ask about early access
    </a>
  );
}

/**
 * The home page (#210, #243): one booking seen from both sides, then where
 * Lumina itself stands, drawn as a day on its own calendar, what is planned
 * and how big it is, and what an owner would ask before trusting it. Every claim on it is true of the code in this
 * repository; the status comes from lib/site/progress.ts, and how it is said
 * from docs/voice.md.
 */
export default function HomePage() {
  const openSignup = offersAccounts();
  return (
    <div data-home className={`bg-canvas text-ink min-h-screen ${displayFont}`}>
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 sm:px-8">
        <Link
          href="/"
          className="focus-visible:outline-focus flex min-h-11 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <FirstLight size={28} />
          <span className="text-ink-strong text-lg font-semibold tracking-tight">
            Lumina
          </span>
        </Link>
        {/* Sign in at every width: an owner on a phone needs it too (#209). */}
        <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
          {!isSiteOnly() && (
            <Link
              href="/auth/signin"
              prefetch={false}
              className={buttonVariants({
                variant: 'ghost',
                className: 'min-h-11',
              })}
            >
              Sign in
            </Link>
          )}
          <MainAction place="header" />
          <ThemeSwitch />
        </nav>
      </header>

      <main id="main-content">
        <section
          aria-labelledby="home-title"
          className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-x-10 gap-y-14 px-5 pt-10 pb-16 sm:px-8 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-x-16 lg:pt-14 lg:pb-20"
        >
          <div>
            <h1
              id="home-title"
              className="font-display text-ink-strong text-[2.875rem] leading-[1.04] tracking-[-0.01em] text-balance lg:text-[4rem]"
            >
              A client books. It lands on your stylist’s calendar.
            </h1>
            <p className="text-ink-soft mt-7 max-w-[34rem] text-lg leading-8">
              Lumina is booking and front-desk software for salons and
              barbershops. Online bookings, phone calls and walk-ins share one
              calendar, so a stylist can’t be booked twice for the same time.
              It’s open source: you can run your own copy and keep your own
              data.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3">
              <MainAction place="page" />
              <a
                href="#where-it-stands"
                className={`${textLink} inline-flex min-h-11 items-center`}
              >
                See what works and what’s planned
              </a>
            </div>
            <p className="text-ink-muted mt-5 max-w-[34rem] text-sm leading-6">
              In pre-release: not ready for a salon’s real clients yet.
              {!openSignup &&
                ' The button opens a short form on Effuse Labs’ site. Tell us how your front desk works today, and we’ll write back.'}
            </p>
          </div>
          <TicketPreview presets={PRESETS} />
        </section>

        {/* No rule above it: this is the hero's booking, seen from the salon. */}
        <section
          aria-labelledby="at-the-salon"
          className="mx-auto max-w-6xl px-5 pt-4 pb-20 sm:px-8 lg:pb-28"
        >
          <h2 id="at-the-salon" className={title}>
            The same booking, at the salon
          </h2>
          <p className={lead}>
            Ana’s balayage is in Mika’s column at 2 PM, and she’s in the chair.
            The gold line shows the time now.
          </p>
          <div className="mt-8 grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
            <DayPreview />
            <dl className="space-y-8 lg:pt-2">
              {AT_THE_SALON.map(({ term, detail }) => (
                <div key={term}>
                  <dt className="text-ink-strong text-lg leading-7 font-semibold text-balance">
                    {term}
                  </dt>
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
              What works, and what’s left before launch
            </h2>
            <p className={lead}>
              Lumina’s progress, on its own calendar. Everything above the “Now”
              line is built. Everything below it still needs work, and links to
              where that’s tracked on GitHub, along with{' '}
              <a href={siteLinks.plan} className={textLink}>
                the full plan
              </a>
              .
            </p>
            <div className="mt-10">
              <ProgressSheet />
            </div>
          </div>
        </section>

        <section aria-labelledby="planned" className="border-line border-t">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
            <h2 id="planned" className={title}>
              What else is planned
            </h2>
            <p className={lead}>
              None of this is built yet, and there are no dates until there’s
              something to show. The longer the block beside a feature, the more
              there is to build: small is one change, medium is a few, and large
              is a stage of work on its own.
            </p>
            <div className="mt-10">
              <PlannedFeatures />
            </div>
          </div>
        </section>

        <section aria-labelledby="questions" className="border-line border-t">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
            <h2 id="questions" className={title}>
              Questions an owner would ask
            </h2>
            <dl className="mt-10 gap-x-16 md:columns-2">
              {QUESTIONS.map(({ question, answer }) => (
                <div key={question} className="mb-9 break-inside-avoid">
                  <dt className="text-ink-strong text-lg leading-7 font-semibold">
                    {question}
                  </dt>
                  <dd className="text-ink-soft mt-1.5 max-w-[34rem] leading-7">
                    {answer}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-4">
              <MainAction place="page" />
              {!openSignup && (
                <p className="text-ink-soft max-w-[30rem] leading-7">
                  Tell Effuse Labs about your salon, and what you’d need from
                  Lumina first.
                </p>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-line border-t">
        <div className="text-ink-soft mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm sm:px-8 md:flex-row md:items-center md:justify-between">
          <p className="flex items-center gap-2">
            <FirstLight size={18} />
            <span>
              Lumina is built by{' '}
              <a href={siteLinks.effuseLabs} className={textLink}>
                Effuse Labs
              </a>{' '}
              in Winnipeg.
            </span>
          </p>
          <ul className="flex flex-wrap gap-x-6">
            {[
              { name: 'Source code', href: siteLinks.source },
              { name: 'Licence', href: siteLinks.licence },
              { name: 'The plan', href: siteLinks.plan },
              { name: 'Contact', href: siteLinks.contact },
            ].map(({ name, href }) => (
              <li key={name}>
                <a href={href} className={footerLink}>
                  {name}
                </a>
              </li>
            ))}
            {!isSiteOnly() && (
              <li>
                <Link
                  href="/auth/signin"
                  prefetch={false}
                  className={footerLink}
                >
                  Sign in
                </Link>
              </li>
            )}
          </ul>
        </div>
      </footer>
    </div>
  );
}
