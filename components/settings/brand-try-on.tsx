import type { LogoPlate } from '@/lib/branding/logo-plate';
import type { PresetOption } from './look-section';

/** The colours of one theme, from the tokens, handed over by the server. */
export interface PhoneTheme {
  canvas: string;
  surface: string;
  line: string;
  inkStrong: string;
  inkSoft: string;
  inkMuted: string;
}

export interface PreviewService {
  name: string;
  price: number;
  duration: number;
}

interface BrandTryOnProps {
  businessId: string;
  businessSlug: string;
  /** Changes when a colour or logo is saved, so the shared card is redrawn. */
  savedVersion: number;
  businessName: string;
  salonLine: string;
  band: PresetOption;
  logo: { url: string; plate: LogoPlate | null } | null;
  themes: { light: PhoneTheme; dark: PhoneTheme };
  menu: PreviewService[];
  currency: string;
}

/**
 * The brand try-on (#162): the salon's booking page on two phones, one set
 * to light and one to dark, redrawn the moment a colour or logo is chosen.
 * A client's phone decides which they see, so the owner sees both.
 *
 * Each phone draws the top of `/book` at its real size and is scaled down
 * whole, so the proportions are the page's own. The theme's colours come in
 * as values rather than through the page's theme, since one of the two
 * phones is always in the other theme.
 */
export function BrandTryOn({
  businessId,
  businessSlug,
  savedVersion,
  businessName,
  salonLine,
  band,
  logo,
  themes,
  menu,
  currency,
}: BrandTryOnProps) {
  return (
    <div
      data-try-on
      className="min-w-0 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:self-start"
    >
      <figure>
        <div className="flex items-start justify-center gap-3 sm:gap-5">
          {(['light', 'dark'] as const).map(mode => (
            <Phone
              key={mode}
              mode={mode}
              theme={themes[mode]}
              bandColour={band[mode]}
              businessName={businessName}
              salonLine={salonLine}
              logo={logo}
              menu={menu}
              currency={currency}
            />
          ))}
        </div>
        <figcaption className="text-ink-soft mx-auto mt-5 max-w-xs text-center text-sm">
          Your booking page in {band.name}, on a phone set to light and one set
          to dark. Each client’s phone chooses.
        </figcaption>
      </figure>

      <div className="border-line mt-8 border-t pt-6">
        <h3 className="text-ink-strong text-sm font-medium">
          When the link is shared
        </h3>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          data-link-card
          src={`/book/${businessId}/opengraph-image?v=${savedVersion}`}
          alt={`The card a message shows for ${businessName}’s booking link`}
          width={1200}
          height={630}
          loading="lazy"
          className="border-line mt-3 h-auto w-full rounded-lg border"
        />
        <p className="text-ink-soft mt-4 text-sm">
          For the counter or the window: a card with your booking link as a QR
          code.{' '}
          <a
            href={`/dashboard/${businessSlug}/settings/counter-card`}
            className="text-ink-strong underline underline-offset-4"
          >
            Print a counter card
          </a>
        </p>
      </div>
    </div>
  );
}

function Phone({
  mode,
  theme,
  bandColour,
  businessName,
  salonLine,
  logo,
  menu,
  currency,
}: {
  mode: 'light' | 'dark';
  theme: PhoneTheme;
  bandColour: string;
  businessName: string;
  salonLine: string;
  logo: BrandTryOnProps['logo'];
  menu: PreviewService[];
  currency: string;
}) {
  const plate =
    mode === 'light'
      ? logo?.plate === 'dark'
        ? theme.inkStrong
        : theme.surface
      : logo?.plate === 'light'
        ? theme.inkStrong
        : theme.surface;
  const money = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  });

  return (
    <div
      data-phone={mode}
      // Staggered, as two phones stand on a counter.
      className={`border-line-strong bg-surface-raised shadow-lit shrink-0 rounded-3xl border p-1.5 ${
        mode === 'dark' ? 'mt-10' : ''
      }`}
    >
      <div
        aria-hidden="true"
        className="h-72 w-36 overflow-hidden rounded-2xl sm:h-80 sm:w-40"
        style={{ background: theme.canvas }}
      >
        {/* 320px wide, as a phone is, drawn at about half. */}
        <div className="w-80 origin-top-left scale-[.45] sm:scale-50">
          <div
            data-try-on-band
            className={`transition-colors duration-(--duration-base) ${
              logo ? 'h-24' : 'h-12'
            }`}
            style={{ background: bandColour }}
          />
          <div className="px-5">
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={logo.url}
                alt=""
                className="-mt-8 size-16 rounded-xl border object-contain p-1.5"
                style={{ background: plate, borderColor: theme.line }}
              />
            )}
            <p
              className="mt-4 truncate text-2xl font-semibold tracking-tight"
              style={{ color: theme.inkStrong }}
            >
              {businessName}
            </p>
            {salonLine && (
              <p
                className="mt-1 truncate text-sm"
                style={{ color: theme.inkSoft }}
              >
                {salonLine}
              </p>
            )}
            <ul className="mt-8 border-t" style={{ borderColor: theme.line }}>
              {menu.map(service => (
                <li
                  key={service.name}
                  className="flex min-h-16 items-baseline gap-4 border-b py-3"
                  style={{ borderColor: theme.line }}
                >
                  <span
                    className="min-w-0 flex-1 truncate font-medium"
                    style={{ color: theme.inkStrong }}
                  >
                    {service.name}
                  </span>
                  <span
                    className="text-sm tabular-nums"
                    style={{ color: theme.inkMuted }}
                  >
                    {service.duration} min
                  </span>
                  <span
                    className="font-medium tabular-nums"
                    style={{ color: theme.inkStrong }}
                  >
                    {money.format(service.price)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
