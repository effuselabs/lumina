import { SettingsView } from '@/components/settings/settings-view';
import { requireBusinessAccess } from '@/lib/auth';
import { brandPreview } from '@/lib/settings/brand-preview';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Settings' };

/**
 * Settings (#162), for owners and managers. Read on the server, scoped by the
 * business the access check has just proved this person belongs to.
 */
export default async function SettingsPage(props: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  const { user, business, role } = await requireBusinessAccess(businessSlug, [
    'OWNER',
    'MANAGER',
  ]);

  const preview = await brandPreview(business.id);
  if (!preview) notFound();

  return (
    <SettingsView
      businessSlug={businessSlug}
      businessName={business.name}
      role={role}
      userName={user.name || user.email || 'User'}
      settings={preview.settings}
      bookingUrl={preview.bookingUrl}
      presets={preview.presets}
      themes={preview.themes}
      menu={preview.menu}
      currency={preview.currency}
      salonLine={preview.salonLine}
    />
  );
}
