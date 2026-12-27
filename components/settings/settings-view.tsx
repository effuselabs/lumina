'use client';

import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { usePrivacy } from '@/components/device/use-privacy';
import { BrandSections, type BrandSectionsProps } from './brand-sections';
import type { ClosedDates } from '@/lib/schedule/schedule-client';
import { ClosedDatesSection } from './closed-dates-section';
import { DeviceSection } from './device-section';
import { HoursSection } from './hours-section';
import type { TaxRule } from '@/lib/sales/taxes';
import { ChangesSection } from './changes-section';
import { PoliciesSection } from './policies-section';
import { RecordsSection } from './records-section';
import { RemindersSection } from './reminders-section';
import { TakingsSection } from './takings-section';
import { type Taxables, TaxesSection } from './taxes-section';

interface SettingsViewProps extends BrandSectionsProps {
  role: string;
  userName: string;
  /** For the owner; null for anyone else. */
  taxes: { rules: TaxRule[]; taxables: Taxables } | null;
  /** From today, on the salon's calendar. */
  closed: { today: string; dates: ClosedDates[] };
}

/**
 * Settings (#162): the booking link, how the booking page looks, opening
 * hours, and what stylists see. On a wide screen the brand try-on stands
 * beside the form, so a colour or a logo is seen on both kinds of phone the
 * moment it is chosen; on a phone it follows the section that changes it.
 */
export function SettingsView({
  role,
  userName,
  taxes,
  closed,
  ...brand
}: SettingsViewProps) {
  const { businessSlug, businessName, settings } = brand;
  const { shared } = usePrivacy();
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
          <BrandSections {...brand} />
          <HoursSection
            businessId={settings.id}
            staffHref={`/dashboard/${businessSlug}/staff`}
            initial={settings.hours}
            staffedDays={settings.staffedDays}
          />
          <ClosedDatesSection
            businessId={settings.id}
            businessSlug={businessSlug}
            {...closed}
          />
          <ChangesSection
            businessId={settings.id}
            initial={settings.changeNoticeHours}
          />
          <RemindersSection
            businessId={settings.id}
            initiallyOn={settings.sendReminderEmail}
          />
          <PoliciesSection
            businessId={settings.id}
            initial={settings.policies}
          />
          {taxes && (
            <TaxesSection
              businessId={settings.id}
              taxes={taxes.rules}
              taxables={taxes.taxables}
            />
          )}
          {role === 'OWNER' && (
            <TakingsSection
              businessId={settings.id}
              initiallyShown={settings.showTakingsToStaff}
            />
          )}
          {role === 'OWNER' && !shared && (
            <RecordsSection
              businessId={settings.id}
              businessSlug={businessSlug}
            />
          )}
          <DeviceSection />
        </div>
      </div>
    </DashboardLayout>
  );
}
