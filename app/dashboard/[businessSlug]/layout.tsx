import { DeskProvider } from '@/components/desk/desk-provider';
import { DeviceProvider } from '@/components/device/device-provider';
import { NotificationsProvider } from '@/components/notifications/notifications-provider';
import { requireBusinessAccess } from '@/lib/auth';
import { requestDevice } from '@/lib/device/device-cookies';
import { unreadNotices } from '@/lib/services/staff-notifications';
import { displayFontVariable } from '../../fonts/display';

/**
 * Every dashboard page knows its device (shared or not, #163) and has the
 * front desk: the booking sheet and the ⌘K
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
  const [unread, device] = await Promise.all([
    unreadNotices(business.id, user.id),
    requestDevice(),
  ]);

  return (
    <DeviceProvider preferences={device} logo={business.logo}>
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
            className={`contents ${displayFontVariable} [--font-display:var(--font-fraunces),Georgia,serif]`}
            // On the server too, so the header arrives Solid on a shared device
            // rather than turning Solid after the page has loaded.
            data-surfaces={device.glass ? undefined : 'solid'}
            data-motion={device.reduceMotion ? 'reduce' : undefined}
          >
            {props.children}
          </div>
        </NotificationsProvider>
      </DeskProvider>
    </DeviceProvider>
  );
}
