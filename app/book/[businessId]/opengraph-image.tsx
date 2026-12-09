import { readFile } from 'fs/promises';
import { join } from 'path';
import { ImageResponse } from 'next/og';
import { bookingPresets, palette } from '@/lib/design/tokens';
import { getBusinessForPublicBooking } from '@/lib/services/business-service';
import { storedLogo } from '@/lib/services/business-settings';

/**
 * The card a salon's booking link unfurls into when it is shared (#162):
 * the salon's band, its logo, its name and where it is, in the booking
 * page's light theme, which reads in a light or a dark chat. It is the
 * salon's card, so Lumina is not on it (docs/visual-language.md).
 *
 * Public, as everything under /book is. A salon that does not take online
 * bookings gets a plain card with nothing of the salon's on it.
 */

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Book an appointment online';

const light = palette.light;

export default async function Image(props: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await props.params;
  const business = await getBusinessForPublicBooking(businessId).catch(
    () => null
  );
  const band = bookingPresets[business?.preset ?? 'graphite'].light;
  const logo = business ? await logoSource(businessId, business.logo) : null;
  const plate =
    business?.logoPlate === 'dark' ? light.inkStrong : light.surface;
  const line = [business?.address, business?.city].filter(Boolean).join(', ');

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: light.canvas,
        color: light.inkStrong,
      }}
    >
      <div style={{ height: 210, background: band, display: 'flex' }} />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          padding: '0 88px',
          flex: 1,
        }}
      >
        {logo ? (
          <div
            style={{
              marginTop: -80,
              width: 160,
              height: 160,
              borderRadius: 32,
              border: `2px solid ${light.line}`,
              background: plate,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logo}
              alt=""
              width={128}
              height={128}
              style={{ objectFit: 'contain' }}
            />
          </div>
        ) : (
          <div style={{ height: 40, display: 'flex' }} />
        )}
        <div
          style={{
            marginTop: 36,
            fontSize: 76,
            lineHeight: 1.1,
            letterSpacing: '-0.02em',
            display: 'flex',
          }}
        >
          {business?.name ?? 'Book an appointment'}
        </div>
        {line && (
          <div
            style={{
              marginTop: 12,
              fontSize: 34,
              color: light.inkSoft,
              display: 'flex',
            }}
          >
            {line}
          </div>
        )}
        <div
          style={{
            marginTop: 'auto',
            marginBottom: 64,
            fontSize: 34,
            color: light.ink,
            display: 'flex',
          }}
        >
          {business ? 'Book online. No account needed.' : ''}
        </div>
      </div>
    </div>,
    size
  );
}

/**
 * The logo as the card can draw it: inline, so drawing the card never
 * fetches. An uploaded one comes from the database; the seeded demo salon's
 * is a file under public/.
 */
async function logoSource(
  businessId: string,
  logo: string | undefined
): Promise<string | null> {
  if (!logo) return null;
  const stored = await storedLogo(businessId);
  if (stored) {
    return `data:image/png;base64,${Buffer.from(stored.png).toString('base64')}`;
  }
  if (/^\/[a-z0-9/-]+\.svg$/i.test(logo)) {
    const svg = await readFile(join(process.cwd(), 'public', logo)).catch(
      () => null
    );
    if (svg) return `data:image/svg+xml;base64,${svg.toString('base64')}`;
  }
  return null;
}
