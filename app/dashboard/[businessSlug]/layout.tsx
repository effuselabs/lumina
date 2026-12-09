import { DeskProvider } from '@/components/desk/desk-provider';
import { NotificationsProvider } from '@/components/notifications/notifications-provider';
import { requireBusinessAccess } from '@/lib/auth';
import { unreadNotices } from '@/lib/services/staff-notifications';
import { dashboardFontVariable } from '../../fonts/display';

/**
 * Every dashboard page has the front desk: the booking sheet and the ⌘K
 * palette (#159), and for a stylist the header's bell (#104), keyed to the
 * business the signed-in person was just proved to belong to. Each page
 * still checks access for itself.
 */
export default async function BusinessLayout(props: {
  children: React.ReactNode;
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  const { user, business, role } = await requireBusinessAccess(businessSlug);
  const unread = await unreadNotices(business.id, user.id);

  return (
    <DeskProvider
      businessId={business.id}
      businessSlug={businessSlug}
      role={role}
    >
      <NotificationsProvider
        businessId={business.id}
        businessSlug={businessSlug}
        unread={unread}
      >
        {/* Page headings are Fraunces, preloaded here (app/fonts/display.ts). */}
        <div
          className={`contents ${dashboardFontVariable} [--font-display:var(--font-fraunces),Georgia,serif]`}
        >
          {props.children}
        </div>
      </NotificationsProvider>
    </DeskProvider>
  );
}
