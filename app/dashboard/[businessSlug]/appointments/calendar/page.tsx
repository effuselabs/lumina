import { CalendarView } from '@/components/calendar/calendar-view';
import { requireBusinessAccess } from '@/lib/auth';
import { salonToday } from '@/lib/booking/booking-days';
import { prisma } from '@/lib/prisma';
import { calendarDay } from '@/lib/services/calendar-day';
import { canSendEmail } from '@/lib/email/provider';
import { requestDevice } from '@/lib/device/device-cookies';
import { privateDay } from '@/lib/device/private-view';
import {
  HIDDEN_STYLISTS_COOKIE,
  hiddenStylists,
} from '@/lib/calendar/shown-stylists';
import { cookies } from 'next/headers';

export const metadata = { title: 'Calendar' };

/**
 * The calendar (#160): one day, a column per stylist. The first day is read
 * here, on the server, so the page arrives drawn; moving between days reads
 * them from the desk's day API. `?date=YYYY-MM-DD` opens on another day.
 */
export default async function CalendarPage(props: {
  params: Promise<{ businessSlug: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const [{ businessSlug }, { date }] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  const { user, business, role } = await requireBusinessAccess(businessSlug);

  // Scoped by the business the check just proved access to.
  const { currency } = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
    select: { currency: true },
  });
  const wanted =
    date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))
      ? date
      : salonToday(business.timezone);
  const [day, device, jar] = await Promise.all([
    calendarDay(business.id, wanted, { role, userId: user.id }),
    requestDevice(),
    cookies(),
  ]);
  const initial = device.shared ? privateDay(day) : day;

  return (
    <CalendarView
      businessId={business.id}
      businessSlug={businessSlug}
      businessName={business.name}
      currency={currency}
      canEmail={canSendEmail()}
      role={role}
      userName={user.name || user.email || 'User'}
      initial={initial}
      initiallyHidden={hiddenStylists(jar.get(HIDDEN_STYLISTS_COOKIE)?.value)}
    />
  );
}
