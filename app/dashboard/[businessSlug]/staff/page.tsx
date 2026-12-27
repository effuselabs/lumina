import { StaffView } from '@/components/staff/staff-view';
import { requireBusinessAccess } from '@/lib/auth';
import { salonToday } from '@/lib/booking/booking-days';
import { requestDevice } from '@/lib/device/device-cookies';
import { prisma } from '@/lib/prisma';
import { staffRoster } from '@/lib/services/staff-roster';
import {
  daysWorked,
  editableWeek,
  hoursSummary,
} from '@/lib/staff/week-summary';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Staff' };

/**
 * Staff (#164): the team as a rota, each stylist's week at a glance, and for
 * owners and managers their hours to change (#232), their pay terms (#124)
 * and invitations. Pay and email never reach anyone else, or a shared
 * front-desk device (#163).
 */
export default async function StaffPage(props: {
  params: Promise<{ businessSlug: string }>;
  searchParams: Promise<{ stylist?: string | string[] }>;
}) {
  const [{ businessSlug }, search] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  const { user, business, role } = await requireBusinessAccess(businessSlug);

  const [place, device] = await Promise.all([
    prisma.business.findUnique({
      where: { id: business.id },
      select: { currency: true, timezone: true },
    }),
    requestDevice(),
  ]);
  if (!place) notFound();

  const managing = role === 'OWNER' || role === 'MANAGER';
  const private_ = managing && !device.shared;
  const roster = await staffRoster(business.id, place);
  const today = new Date()
    .toLocaleDateString('en-US', { timeZone: place.timezone, weekday: 'short' })
    .slice(0, 3);
  const todayIndex = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(
    today
  );

  return (
    <StaffView
      businessId={business.id}
      businessSlug={businessSlug}
      businessName={business.name}
      role={role}
      userName={user.name || user.email || 'User'}
      managing={managing}
      today={todayIndex}
      date={salonToday(place.timezone)}
      currency={place.currency}
      stylists={roster.stylists.map(stylist => ({
        id: stylist.id,
        name: stylist.name,
        title: stylist.title,
        active: stylist.active,
        days: daysWorked(stylist.week),
        hours: hoursSummary(stylist.week),
        services: stylist.services.map(service => service.name),
        week: managing ? editableWeek(stylist.week) : null,
        email: private_ ? stylist.email : null,
        account: stylist.email !== null,
        signIn:
          private_ && !stylist.email && stylist.active
            ? { invitedAt: stylist.invitedAt }
            : null,
        pay: private_ ? stylist.pay : null,
        // A manager changes stylists' details, not an owner's or a manager's
        // (`saveStaffDetails` holds the rule).
        // Null for whoever can't be removed, or isn't the owner's to.
        leaving:
          role === 'OWNER' &&
          private_ &&
          stylist.onTeam &&
          stylist.role !== 'OWNER'
            ? { upcoming: stylist.upcoming }
            : null,
        details:
          private_ && (role === 'OWNER' || stylist.role === 'STAFF')
            ? { id: stylist.id, ...stylist.details }
            : null,
      }))}
      invitations={managing ? roster.invitations : []}
      // Opened from the ⌘K palette (#105).
      openStylistId={typeof search.stylist === 'string' ? search.stylist : null}
    />
  );
}
