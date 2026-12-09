import { FirstLight } from '@/components/brand/first-light';
import { DayPreview } from '@/components/home/day-preview';
import { ThemeSwitch } from '@/components/home/theme-switch';
import { TicketPreview } from '@/components/home/ticket-preview';
import { buttonVariants } from '@/components/ui/button-variants';
import { bookingPresets } from '@/lib/design/tokens';
import Link from 'next/link';
import { displayFontVariable } from './fonts/display';

const SOURCE = 'https://github.com/effuselabs/lumina';

/** The eight booking-page colours, Champagne first, for the example ticket. */
const PRESETS = Object.entries(bookingPresets).map(([id, preset]) => ({
  id,
  name: preset.name,
  light: preset.light,
  dark: preset.dark,
}));
const PLAN = `${SOURCE}/blob/main/docs/PLAN.md`;

/** What the calendar does, said the way a salon would ask about it. */
const AT_THE_SALON = [
  {
    term: 'A column for each stylist',
    detail:
      'Their hours drawn, the time they’re off shaded, and every visit in its service’s colour.',
  },
  {
    term: 'Moves that can’t double-book',
    detail:
      'Drag a visit to another time or stylist. If they’re taken, it goes back and says why; if not, Undo is right there.',
  },
  {
    term: 'Check-in at the desk',
    detail:
      'From the calendar or from Today, so everyone can see who has arrived.',
  },
  {
    term: 'Phone-ins in one sheet',
    detail:
      'Client, service, stylist and time on one screen, without leaving the calendar. ⌘K finds any client.',
  },
  {
    term: 'A day of their own for stylists',
    detail:
      'My day shows a stylist their clients, their gaps and their new bookings. The salon’s takings stay with the owner unless they share them.',
  },
];

const WORKING = [
  'A booking page for each salon, offering only times that are free',
  'The calendar: moves, check-in, cancel and Undo',
  'Booking at the desk, and ⌘K',
  'Today for owners, My day for stylists',
  'Each salon’s data kept apart from every other’s',
];

const NOT_YET = [
  'Emails to clients and staff aren’t delivered yet',
  'Settings for hours, the booking link, the logo and the page’s colour are being rebuilt',
  'Paid managed hosting is planned, not offered',
];

/**
 * The home page (#210): one booking seen from both sides. The ticket the
 * client gets is the centrepiece, the same visit sits on the stylist's
 * column below it, and the page says plainly what works and what doesn't
 * yet. Every claim on it is true of the code in this repository.
 */
export default function HomePage() {
  return (
    <div
      data-home
      className={`bg-canvas text-ink min-h-screen ${displayFontVariable} [--font-display:var(--font-fraunces),Georgia,serif]`}
    >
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
          <Link
            href="/auth/signup"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            Get started
          </Link>
          <ThemeSwitch />
        </nav>
      </header>

      <section
        aria-labelledby="home-title"
        className="mx-auto grid max-w-6xl items-center gap-x-16 gap-y-14 px-5 pt-10 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-16 lg:pb-28"
      >
        <div className="max-w-xl">
          <h1
            id="home-title"
            className="text-ink-strong text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.03em] text-balance sm:text-[3.5rem] lg:text-[4rem]"
          >
            A client books. It lands in your stylist’s column.
          </h1>
          <p className="text-ink-soft mt-7 max-w-[36rem] text-lg leading-8">
            Lumina is booking, calendar and front-desk software for salons and
            barbershops. Clients book on your salon’s own page, from the times
            that are really free. The visit appears under the stylist they
            chose, and the desk checks them in when they walk through the door.
          </p>
          <p className="text-ink-soft mt-4 max-w-[36rem] leading-7">
            It’s open source, free to run yourself under the AGPL, and still in
            pre-release.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/auth/signup"
              className={buttonVariants({ size: 'lg' })}
            >
              Get started
            </Link>
            <a
              href={SOURCE}
              className={buttonVariants({ variant: 'outline', size: 'lg' })}
            >
              Read the source
            </a>
          </div>
        </div>
        <TicketPreview presets={PRESETS} />
      </section>

      <section aria-labelledby="at-the-salon" className="border-line border-t">
        <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-10 px-5 py-20 sm:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:py-28">
          <div className="lg:col-start-2">
            <h2
              id="at-the-salon"
              className="text-ink-strong text-3xl leading-tight font-semibold tracking-[-0.02em] text-balance"
            >
              The same booking, at the salon
            </h2>
            <p className="text-ink-soft mt-4 max-w-[34rem] leading-7">
              Ana’s balayage is on Mika’s column at 2 PM, and she has just been
              checked in. The gold line is now.
            </p>
          </div>
          {/* Beside the list on wide screens, and held in view while it
              scrolls; between the introduction and the list on a phone. */}
          <div className="lg:sticky lg:top-8 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start">
            <DayPreview />
          </div>
          <dl className="space-y-6 lg:col-start-2">
            {AT_THE_SALON.map(({ term, detail }) => (
              <div key={term}>
                <dt className="text-ink-strong font-semibold">{term}</dt>
                <dd className="text-ink-soft mt-1 max-w-[34rem] leading-7">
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
          <h2
            id="where-it-stands"
            className="text-ink-strong text-3xl leading-tight font-semibold tracking-[-0.02em]"
          >
            Where it stands
          </h2>
          <p className="text-ink-soft mt-4 max-w-[40rem] leading-7">
            Lumina is in pre-release and not ready for a salon’s real clients
            yet. It is ready to read, to run on your own machine, and to
            contribute to.{' '}
            <a
              href={PLAN}
              className="text-ink-strong underline underline-offset-4"
            >
              The plan
            </a>{' '}
            says what’s being built next, and why.
          </p>
          <div className="mt-10 grid gap-10 sm:grid-cols-2">
            <div>
              <h3 className="text-ink-strong font-semibold">Working now</h3>
              <ul className="mt-3 space-y-2">
                {WORKING.map(item => (
                  <li key={item} className="text-ink-soft flex gap-3 leading-7">
                    <span
                      aria-hidden="true"
                      className="bg-ink-success mt-3 size-1.5 shrink-0 rounded-full"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-ink-strong font-semibold">Not yet</h3>
              <ul className="mt-3 space-y-2">
                {NOT_YET.map(item => (
                  <li key={item} className="text-ink-soft flex gap-3 leading-7">
                    <span
                      aria-hidden="true"
                      className="border-ink-muted mt-2.5 size-2 shrink-0 rounded-full border"
                    />
                    {item}
                  </li>
                ))}
              </ul>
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
              <a
                href="https://effuse.io"
                className="text-ink-strong underline underline-offset-4"
              >
                Effuse Labs
              </a>
              . Licensed under the AGPL.
            </span>
          </p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            <li>
              <a
                href={SOURCE}
                className="hover:text-ink-strong underline-offset-4 hover:underline"
              >
                Source
              </a>
            </li>
            <li>
              <Link
                href="/design-system"
                className="hover:text-ink-strong underline-offset-4 hover:underline"
              >
                Design system
              </Link>
            </li>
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
