import { PrintButton } from '@/components/settings/print-button';
import { requireBusinessAccess } from '@/lib/auth';
import { bookingQrSvg } from '@/lib/branding/counter-card';
import { bookingPresets, palette } from '@/lib/design/tokens';
import { salonSettings } from '@/lib/services/business-settings';
import Link from 'next/link';
import { notFound } from 'next/navigation';

/** On paper the card is ink on white, whichever theme the screen is in. */
const paper = palette.light;

export const metadata = { title: 'Counter card' };

/**
 * A printable counter card (#162): the salon's band and logo, its name, and
 * a QR code of its booking link, to stand by the till or go in the window.
 * Drawn on the server; the only script is the Print button's.
 */
export default async function CounterCardPage(props: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  const { business } = await requireBusinessAccess(businessSlug, [
    'OWNER',
    'MANAGER',
  ]);
  const settings = await salonSettings(business.id);
  if (!settings) notFound();

  const origin = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
  const url = `${origin}/book/${business.id}`;
  const qr = await bookingQrSvg(url, {
    ink: paper.inkStrong,
    paper: paper.surface,
  });
  const band = bookingPresets[settings.preset].light;
  const plate =
    settings.logo?.plate === 'dark' ? paper.inkStrong : paper.surface;

  return (
    <main
      id="main-content"
      data-counter-page
      className="bg-canvas text-ink min-h-screen px-4 py-8"
    >
      {/* Paper, not screen: a letter page with the card in its middle, the
          band's colour printed rather than dropped as a background, and
          nothing else. Here rather than in the stylesheet every page loads. */}
      <style>{`@page { size: letter portrait; margin: 0.5in; }
@media print {
  body { background: none; }
  [data-counter-page] { padding: 0; }
  [data-print-hide] { display: none; }
  [data-counter-card] { max-width: 5in; border-radius: 0; }
}`}</style>

      <div
        data-print-hide
        className="mx-auto mb-8 flex max-w-md items-center justify-between gap-4"
      >
        <Link
          href={`/dashboard/${businessSlug}/settings`}
          className="text-ink-strong text-sm underline underline-offset-4"
        >
          Back to Settings
        </Link>
        <PrintButton className="bg-ink-strong text-canvas hover:bg-ink focus-visible:outline-focus h-10 rounded-lg px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2" />
      </div>

      <article
        data-counter-card
        aria-label={`Counter card for ${business.name}`}
        className="mx-auto flex w-full max-w-md flex-col overflow-hidden rounded-xl border"
        style={{
          aspectRatio: '5 / 7',
          printColorAdjust: 'exact',
          background: paper.surface,
          color: paper.inkStrong,
          borderColor: paper.lineStrong,
        }}
      >
        <div
          style={{ background: band, height: settings.logo ? '18%' : '9%' }}
        />
        <div
          className="flex flex-1 flex-col items-center text-center"
          style={{ padding: '0 10% 8%' }}
        >
          {settings.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={settings.logo.url}
              alt=""
              className="-mt-10 size-20 rounded-xl border object-contain p-2"
              style={{ background: plate, borderColor: paper.line }}
            />
          )}
          <h1 className="mt-5 text-2xl font-semibold tracking-tight">
            {business.name}
          </h1>
          <p className="mt-auto text-lg font-medium">Scan to book</p>
          <div
            data-qr
            className="mt-3 aspect-square"
            style={{ width: '62%' }}
            // An SVG the qrcode package drew on the server from this salon's
            // own booking link: no outside text reaches it.
            dangerouslySetInnerHTML={{ __html: qr }}
          />
          <p
            className="mt-4 text-xs break-all"
            style={{ color: paper.inkSoft }}
          >
            {url.replace(/^https?:\/\//, '')}
          </p>
          <p className="mt-1 text-xs" style={{ color: paper.inkSoft }}>
            No account or app needed.
          </p>
        </div>
      </article>
    </main>
  );
}
