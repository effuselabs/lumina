import { TodayView } from '@/components/today/today-view';
import { requireBusinessAccess } from '@/lib/auth';
import { todayView } from '@/lib/services/today';
import { requestDevice } from '@/lib/device/device-cookies';

/**
 * The overview (#161): Today for owners and managers, My day for stylists.
 * Read on the server, in the salon's timezone, scoped by the business the
 * access check has just proved this person belongs to.
 */
export default async function BusinessDashboardPage(props: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  const { user, business, role } = await requireBusinessAccess(businessSlug);
  const { shared } = await requestDevice();
  const view = await todayView(business.id, { userId: user.id, role, shared });

  return (
    <TodayView
      businessId={business.id}
      businessSlug={businessSlug}
      businessName={business.name}
      role={role}
      userName={user.name || user.email || 'User'}
      view={view}
    />
  );
}
