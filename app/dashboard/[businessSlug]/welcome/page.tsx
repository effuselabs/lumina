import { WelcomeView } from '@/components/onboarding/welcome-view';
import { requireBusinessAccess } from '@/lib/auth';
import { brandPreview } from '@/lib/settings/brand-preview';
import { notFound } from 'next/navigation';

export const metadata = {
  title: 'Your salon is set up | Lumina',
};

/**
 * Where onboarding ends (#164): the salon's booking link and its look on the
 * booking page, for the owner who has just set it up. It reads what Settings
 * reads, so it can be come back to.
 */
export default async function WelcomePage(props: {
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
    <WelcomeView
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
      bookable={preview.bookable}
    />
  );
}
