'use client';

import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import type { LogoPlate } from '@/lib/branding/logo-plate';
import type { SalonSettings } from '@/lib/services/business-settings';
import { useState } from 'react';
import { BookingLinkSection } from './booking-link-section';
import {
  BrandTryOn,
  type PhoneTheme,
  type PreviewService,
} from './brand-try-on';
import { DeviceSection } from './device-section';
import { HoursSection } from './hours-section';
import { LookSection, type PresetOption } from './look-section';
import { TakingsSection } from './takings-section';

interface SettingsViewProps {
  businessSlug: string;
  businessName: string;
  role: string;
  userName: string;
  settings: SalonSettings;
  bookingUrl: string;
  presets: PresetOption[];
  themes: { light: PhoneTheme; dark: PhoneTheme };
  menu: PreviewService[];
  currency: string;
  /** The line under the salon's name on /book. */
  salonLine: string;
}

/**
 * Settings (#162): the booking link, how the booking page looks, opening
 * hours, and what stylists see. On a wide screen the brand try-on stands
 * beside the form, so a colour or a logo is seen on both kinds of phone the
 * moment it is chosen; on a phone it follows the section that changes it.
 */
export function SettingsView({
  businessSlug,
  businessName,
  role,
  userName,
  settings,
  bookingUrl,
  presets,
  themes,
  menu,
  currency,
  salonLine,
}: SettingsViewProps) {
  const [preset, setPreset] = useState(settings.preset);
  const [logo, setLogo] = useState<{
    url: string;
    plate: LogoPlate | null;
  } | null>(settings.logo);
  const [savedVersion, setSavedVersion] = useState(0);
  const band = presets.find(option => option.id === preset) ?? presets[0];

  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={userName}
      businessName={businessName}
    >
      <div className="mx-auto max-w-6xl">
        <header className="mb-10">
          <p className="text-ink-muted text-sm">{businessName}</p>
          <h1 className="font-display text-ink-strong text-3xl leading-tight font-normal">
            Settings
          </h1>
        </header>

        <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_23rem]">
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
          <HoursSection
            businessId={settings.id}
            staffHref={`/dashboard/${businessSlug}/staff`}
            initial={settings.hours}
            staffedDays={settings.staffedDays}
          />
          {role === 'OWNER' && (
            <TakingsSection
              businessId={settings.id}
              initiallyShown={settings.showTakingsToStaff}
            />
          )}
          <DeviceSection />
        </div>
      </div>
    </DashboardLayout>
  );
}
