'use client';

import type { LogoPlate } from '@/lib/branding/logo-plate';
import type { SalonSettings } from '@/lib/services/business-settings';
import { useState } from 'react';
import { BookingLinkSection } from './booking-link-section';
import {
  BrandTryOn,
  type PhoneTheme,
  type PreviewService,
} from './brand-try-on';
import { LookSection, type PresetOption } from './look-section';

export interface BrandSectionsProps {
  businessSlug: string;
  businessName: string;
  settings: SalonSettings;
  bookingUrl: string;
  presets: PresetOption[];
  themes: { light: PhoneTheme; dark: PhoneTheme };
  menu: PreviewService[];
  currency: string;
  salonLine: string;
}

/**
 * The booking link, the salon's look, and the try-on that shows the look on
 * both kinds of phone the moment it is chosen. Settings opens with them, and
 * onboarding ends on them. They are grid items: on a wide screen the try-on
 * stands in the second column beside the others.
 */
export function BrandSections({
  businessSlug,
  businessName,
  settings,
  bookingUrl,
  presets,
  themes,
  menu,
  currency,
  salonLine,
}: BrandSectionsProps) {
  const [preset, setPreset] = useState(settings.preset);
  const [logo, setLogo] = useState<{
    url: string;
    plate: LogoPlate | null;
  } | null>(settings.logo);
  const [savedVersion, setSavedVersion] = useState(0);
  const band = presets.find(option => option.id === preset) ?? presets[0];

  return (
    <>
      <BookingLinkSection
        businessId={settings.id}
        url={bookingUrl}
        initiallyOnline={settings.onlineBooking}
      />
      <LookSection
        businessId={settings.id}
        businessName={businessName}
        presets={presets}
        preset={preset}
        onPreset={setPreset}
        logo={logo}
        onLogo={setLogo}
        onSaved={() => setSavedVersion(version => version + 1)}
      />
      <BrandTryOn
        businessId={settings.id}
        businessSlug={businessSlug}
        savedVersion={savedVersion}
        businessName={businessName}
        salonLine={salonLine}
        band={band}
        logo={logo}
        themes={themes}
        menu={menu}
        currency={currency}
      />
    </>
  );
}
