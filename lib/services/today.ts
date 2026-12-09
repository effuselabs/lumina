import type { BusinessRole } from '@prisma/client';
import { salonToday } from '@/lib/booking/booking-days';
import {
  type Gap,
  type TodayFigures,
  canSeeTakings,
  gaps,
  stylistsDay,
  todayFigures,
} from '@/lib/calendar/today';
import { calculateBusinessRevenue } from '@/lib/financial/transaction-service';
import { prisma } from '@/lib/prisma';
import { privateDay } from '@/lib/device/private-view';
import { statsWindows } from '@/lib/services/appointment-stats';
import { type CalendarDay, calendarDay } from '@/lib/services/calendar-day';
import { clockTime } from '@/lib/calendar/working-hours';
import {
  businessTimeToInstant,
  minutesIntoBusinessDay,
} from '@/lib/services/business-time';

/**
 * The overview (#161): "Today" for owners and managers, the whole salon;
 * "My day" for stylists, their own column. Both read the calendar's own day,
 * scoped by a business id the page has already proved the caller belongs to.
 */
export interface TodayView {
  /** Whose day: the salon's, or the signed-in stylist's own. */
  mode: 'salon' | 'stylist';
  day: CalendarDay;
  /** Minutes past the salon's midnight. */
  now: number;
  figures: TodayFigures;
  /** With the instant each starts, so the browser books it without a zone library. */
  gaps: (Gap & { startTime: string })[];
  /** Payments less refunds today, or null when this person may not see it. */
  takings: number | null;
  currency: string;
}

export async function todayView(
  businessId: string,
  viewer: {
    userId: string;
    role: BusinessRole;
    /** A shared front-desk device (#163): no takings, clients by initial. */
    shared?: boolean;
  },
  now: Date = new Date()
): Promise<TodayView> {
  const business = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { timezone: true, currency: true, showTakingsToStaff: true },
  });
  const salonDay = await calendarDay(
    businessId,
    salonToday(business.timezone, now),
    now
  );

  const mode = viewer.role === 'STAFF' ? 'stylist' : 'salon';
  let day = salonDay;
  if (mode === 'stylist') {
    const staff = await prisma.staff.findFirst({
      where: { businessId, userId: viewer.userId },
      select: { id: true },
    });
    // A member with no stylist record has no column: an empty day, not the
    // salon's.
    day = stylistsDay(salonDay, staff?.id ?? '');
  }

  const minute = minutesIntoBusinessDay(now, business.timezone);
  const { today } = statsWindows(now, business.timezone);
  if (viewer.shared) day = privateDay(day);
  const takings =
    !viewer.shared && canSeeTakings(viewer.role, business.showTakingsToStaff)
      ? (await calculateBusinessRevenue(businessId, today.start, today.end))
          .netRevenue
      : null;

  return {
    mode,
    day,
    now: minute,
    figures: todayFigures(day, minute),
    gaps: gaps(day, minute).map(gap => ({
      ...gap,
      startTime: businessTimeToInstant(
        day.date,
        clockTime(gap.start),
        business.timezone
      ).toISOString(),
    })),
    takings,
    currency: business.currency,
  };
}
