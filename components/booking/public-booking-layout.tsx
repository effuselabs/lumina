import { logoPlateClass } from '@/lib/branding/logo-plate';
import { bookingPresets } from '@/lib/design/tokens';
import { BusinessInfo } from '@/types/booking';
import { ReactNode } from 'react';

interface PublicBookingLayoutProps {
  business: BusinessInfo;
  children: ReactNode;
}

/** Where the Source link in the footer points (AGPL §13). */
const SOURCE_URL = 'https://github.com/effuselabs/lumina';

/**
 * A salon's storefront: the frame around its booking flow
 * (docs/visual-language.md, "Booking page"; #158).
 *
 * A band in the salon's preset with nothing on it, its logo on a Solid plate
 * overlapping the band's lower edge, its name, and one line under it. The
 * preset paints the band and nothing else: every word on the page is ink, in
 * whichever theme the client's phone is in, so no salon colour can make its
 * own phone number unreadable (#67, #186). Lumina appears once, in the footer.
 *
 * A server component: nothing here reaches /book's JavaScript.
 */
export function PublicBookingLayout({
  business,
  children,
}: PublicBookingLayoutProps) {
  const preset = bookingPresets[business.preset];
  const line = [business.address, business.city].filter(Boolean).join(', ');

  return (
    <div
      // Takes gold off the page: see bookThemed in lib/design/tokens.ts.
      data-book
      className="bg-canvas text-ink flex min-h-screen flex-col"
    >
      <header>
        <div
          data-salon-band={business.preset}
          aria-hidden="true"
          className={`bg-(--salon-band-light) dark:bg-(--salon-band-dark) ${
            business.logo ? 'h-24 lg:h-40' : 'h-12'
          }`}
          style={
            {
              '--salon-band-light': preset.light,
              '--salon-band-dark': preset.dark,
            } as React.CSSProperties
          }
        />
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
          {business.logo && (
            <div
              className={`${logoPlateClass(business.logoPlate)} border-line -mt-8 size-16 overflow-hidden rounded-xl border p-1.5 shadow-sm lg:-mt-10 lg:size-20`}
            >
              {/* A plain <img>: the optimiser is off (next.config.ts), and
                  next/image would add a client component to a server page. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={business.logo}
                alt={`${business.name} logo`}
                className="size-full rounded-lg object-contain"
              />
            </div>
          )}
          <h1 className="text-ink-strong mt-4 text-2xl font-semibold tracking-tight">
            {business.name}
          </h1>
          {line && <p className="text-ink-soft mt-1 text-sm">{line}</p>}
        </div>
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pt-8 pb-12 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-16">
        <div className="min-w-0">{children}</div>
        <SalonDetails business={business} />
      </div>

      <footer className="text-ink-muted border-line border-t py-6 text-center text-[11px] leading-4">
        Booking by Lumina ·{' '}
        <a
          href={SOURCE_URL}
          className="hover:text-ink-strong underline underline-offset-2"
        >
          Source
        </a>
      </footer>
    </div>
  );
}

/** Monday first, as a salon's week reads. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/** "09:00" → "9 AM", "17:30" → "5:30 PM". */
function clock(time: string | null): string {
  if (!time) return '';
  const [hours, minutes] = time.split(':').map(Number);
  const suffix = hours < 12 ? 'AM' : 'PM';
  const hour = hours % 12 || 12;
  return minutes
    ? `${hour}:${String(minutes).padStart(2, '0')} ${suffix}`
    : `${hour} ${suffix}`;
}

/** Today's day of the week where the salon is. */
function salonWeekday(timezone: string): number {
  const name = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    timeZone: timezone,
  }).format(new Date());
  return DAY_NAMES.indexOf(name);
}

/**
 * How to reach the salon, when it is open, and what it asks of clients. Every
 * link is ink, underlined, in both themes (#67, #186).
 */
function SalonDetails({ business }: { business: BusinessInfo }) {
  const today = salonWeekday(business.timezone);
  const hours = new Map(
    business.businessHours.map(day => [day.dayOfWeek, day])
  );
  const policies = [
    ['Cancellations', business.policies?.cancellationPolicy],
    ['Missed appointments', business.policies?.noShowPolicy],
    ['Before you come in', business.policies?.preparationInstructions],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]));
  const link =
    'text-ink-strong decoration-line-strong hover:decoration-ink-strong underline underline-offset-4';

  return (
    <aside
      aria-label={`About ${business.name}`}
      className="border-line text-ink-soft mt-12 space-y-8 border-t pt-8 text-sm lg:mt-0 lg:border-t-0 lg:pt-1"
    >
      {(business.phone || business.email || business.address) && (
        <section>
          <h2 className="text-ink-strong mb-2 text-sm font-semibold">
            Get in touch
          </h2>
          <ul className="space-y-1.5">
            {business.address && (
              <li>
                {[business.address, business.city].filter(Boolean).join(', ')}
              </li>
            )}
            {business.phone && (
              <li>
                <a href={`tel:${business.phone}`} className={link}>
                  {business.phone}
                </a>
              </li>
            )}
            {business.email && (
              <li>
                <a
                  href={`mailto:${business.email}`}
                  className={`${link} break-all`}
                >
                  {business.email}
                </a>
              </li>
            )}
          </ul>
        </section>
      )}

      {hours.size > 0 && (
        <section>
          <h2 className="text-ink-strong mb-2 text-sm font-semibold">Hours</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 tabular-nums">
            {WEEK.map(day => {
              const entry = hours.get(day);
              if (!entry) return null;
              const isToday = day === today;
              return (
                <div
                  key={day}
                  data-today={isToday || undefined}
                  className={`col-span-2 grid grid-cols-subgrid ${
                    isToday ? 'text-ink-strong font-medium' : ''
                  }`}
                >
                  <dt>
                    {DAY_NAMES[day]}
                    {isToday && <span className="sr-only"> (today)</span>}
                  </dt>
                  <dd className="text-right">
                    {entry.isClosed || !entry.openTime
                      ? 'Closed'
                      : `${clock(entry.openTime)} – ${clock(entry.closeTime)}`}
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      )}

      {policies.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-ink-strong text-sm font-semibold">
            Good to know
          </h2>
          {policies.map(([title, text]) => (
            <details key={title}>
              <summary className="text-ink hover:text-ink-strong cursor-pointer list-none">
                <span className="decoration-line-strong underline underline-offset-4">
                  {title}
                </span>
              </summary>
              <p className="mt-1.5 leading-relaxed">{text}</p>
            </details>
          ))}
        </section>
      )}
    </aside>
  );
}
