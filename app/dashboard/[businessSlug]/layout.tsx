import { SeveralSalons } from '@/components/dashboard/salons-context';
import { DeskProvider } from '@/components/desk/desk-provider';
import { DeviceProvider } from '@/components/device/device-provider';
import { NotificationsProvider } from '@/components/notifications/notifications-provider';
import { auth, requireBusinessAccess } from '@/lib/auth';
import { requestDevice } from '@/lib/device/device-cookies';
import { unreadNotices } from '@/lib/services/staff-notifications';
import { prisma } from '@/lib/prisma';
import type { Metadata } from 'next';
import { displayFont } from '../../fonts/display';

/**
 * Each page's title, then whose salon it is, so three open tabs can be told
 * apart. A page names itself with `metadata`; Today is this folder's own page,
 * which a template skips, so the layout names it.
 */
export async function generateMetadata(props: {
  params: Promise<{ businessSlug: string }>;
}): Promise<Metadata> {
  const { businessSlug } = await props.params;
  const { business } = await requireBusinessAccess(businessSlug);
  return {
    title: {
      absolute: `Today | ${business.name}`,
      template: `%s | ${business.name}`,
    },
  };
}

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
  const [unread, device, session, salons] = await Promise.all([
    unreadNotices(business.id, user.id),
    requestDevice(),
    auth(),
    prisma.businessUser.count({ where: { userId: user.id } }),
  ]);

  return (
    <DeviceProvider
      preferences={device}
      logo={business.logo}
      signedInAt={session?.signedInAt ?? 0}
    >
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
            className={`contents ${displayFont}`}
            // On the server too, so the header arrives Solid on a shared device
            // rather than turning Solid after the page has loaded.
            data-surfaces={device.glass ? undefined : 'solid'}
            data-motion={device.reduceMotion ? 'reduce' : undefined}
          >
            <SeveralSalons value={salons > 1}>{props.children}</SeveralSalons>
          </div>
        </NotificationsProvider>
      </DeskProvider>
    </DeviceProvider>
  );
}
