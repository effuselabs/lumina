import { SettingsView } from '@/components/settings/settings-view';
import { requireBusinessAccess } from '@/lib/auth';
import { bookingPresets, palette } from '@/lib/design/tokens';
import { prisma } from '@/lib/prisma';
import { salonSettings } from '@/lib/services/business-settings';
import { listBookableServices } from '@/lib/services/public-booking-catalogue';
import { notFound } from 'next/navigation';

/** How many of the menu's services the try-on's phones show. */
const PREVIEW_SERVICES = 4;

/**
 * Settings (#162), for owners and managers. Read on the server, scoped by the
 * business the access check has just proved this person belongs to. The
 * token values the try-on draws with are passed down as values, so the
 * token module stays out of the browser's JavaScript.
 */
export default async function SettingsPage(props: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  const { user, business, role } = await requireBusinessAccess(businessSlug, [
    'OWNER',
    'MANAGER',
  ]);

  const [settings, services, place] = await Promise.all([
    salonSettings(business.id),
    listBookableServices(business.id),
    prisma.business.findUnique({
      where: { id: business.id },
      select: { address: true, city: true, currency: true },
    }),
  ]);
  if (!settings || !place) notFound();

  const origin = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
  const theme = (mode: 'light' | 'dark') => ({
    canvas: palette[mode].canvas,
    surface: palette[mode].surface,
    line: palette[mode].line,
    inkStrong: palette[mode].inkStrong,
    inkSoft: palette[mode].inkSoft,
    inkMuted: palette[mode].inkMuted,
  });

  return (
    <SettingsView
      businessSlug={businessSlug}
      businessName={business.name}
      role={role}
      userName={user.name || user.email || 'User'}
      settings={settings}
      bookingUrl={`${origin}/book/${business.id}`}
      presets={Object.entries(bookingPresets).map(([id, preset]) => ({
        id: id as keyof typeof bookingPresets,
        name: preset.name,
        light: preset.light,
        dark: preset.dark,
      }))}
      themes={{ light: theme('light'), dark: theme('dark') }}
      menu={services.slice(0, PREVIEW_SERVICES).map(service => ({
        name: service.name,
        price: service.price,
        duration: service.duration,
      }))}
      currency={place.currency}
      salonLine={[place.address, place.city].filter(Boolean).join(', ')}
    />
  );
}
