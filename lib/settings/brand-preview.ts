import type {
  PhoneTheme,
  PreviewService,
} from '@/components/settings/brand-try-on';
import type { PresetOption } from '@/components/settings/look-section';
import { bookingPresets, palette } from '@/lib/design/tokens';
import { prisma } from '@/lib/prisma';
import {
  type SalonSettings,
  salonSettings,
} from '@/lib/services/business-settings';
import { priceRange } from '@/lib/booking/visit-price';
import { listBookableServices } from '@/lib/services/public-booking-catalogue';

/** How many of the menu's services the try-on's phones show. */
const PREVIEW_SERVICES = 4;

export interface BrandPreview {
  settings: SalonSettings;
  bookingUrl: string;
  presets: PresetOption[];
  themes: { light: PhoneTheme; dark: PhoneTheme };
  menu: PreviewService[];
  /** How many services clients can book; the try-on shows the first few. */
  bookable: number;
  /** The line under the salon's name on /book. */
  salonLine: string;
}

function theme(mode: 'light' | 'dark'): PhoneTheme {
  return {
    canvas: palette[mode].canvas,
    surface: palette[mode].surface,
    line: palette[mode].line,
    inkStrong: palette[mode].inkStrong,
    inkSoft: palette[mode].inkSoft,
    inkMuted: palette[mode].inkMuted,
  };
}

/**
 * What Settings and the end of onboarding need to show the booking link and
 * try the salon's look on its booking page, read on the server for a business
 * the caller has already proved access to. Token values travel as values, so
 * the token module stays out of the browser's JavaScript.
 */
export async function brandPreview(
  businessId: string
): Promise<BrandPreview | null> {
  const [settings, services, place] = await Promise.all([
    salonSettings(businessId),
    listBookableServices(businessId),
    prisma.business.findUnique({
      where: { id: businessId },
      select: { address: true, city: true, currency: true },
    }),
  ]);
  if (!settings || !place) return null;

  const origin = (process.env.NEXT_PUBLIC_APP_URL ?? '').replace(/\/$/, '');
  return {
    settings,
    bookingUrl: `${origin}/book/${businessId}`,
    presets: Object.entries(bookingPresets).map(([id, preset]) => ({
      id: id as keyof typeof bookingPresets,
      name: preset.name,
      light: preset.light,
      dark: preset.dark,
    })),
    themes: { light: theme('light'), dark: theme('dark') },
    menu: services.slice(0, PREVIEW_SERVICES).map(service => ({
      name: service.name,
      price: priceRange(
        service.staff.map(person => person.price),
        place.currency
      ),
      duration: service.duration,
    })),
    bookable: services.length,
    salonLine: [place.address, place.city].filter(Boolean).join(', '),
  };
}
