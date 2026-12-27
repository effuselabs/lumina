import { prisma } from '@/lib/prisma';
import { dateKeyIn } from '@/lib/services/business-time';
import type { StaffNotificationType } from '@prisma/client';
import { DateTime } from 'luxon';

/**
 * A stylist's own notifications (#104): the rows every booking already
 * writes for the stylist booked (`booking-announcements.ts`), which nothing
 * read until now. Each is scoped twice: to a business the route has proved
 * the caller belongs to, and to the caller's own stylist record there. A
 * member who isn't a stylist has none, and gets null.
 */

export interface StaffNotice {
  id: string;
  /** "Ana Silva booked", "… moved their visit", or the message as written for older rows. */
  headline: string;
  /** "Balayage · Tue, Dec 15 at 2:00 PM", when the row says. */
  detail: string | null;
  createdAt: string;
  isRead: boolean;
  /** The visit's day on the salon's calendar, to open it there; or null. */
  date: string | null;
}

/** How many a list shows: the latest. Older ones are on the calendar. */
const LATEST = 20;

/** What a client did, for the rows that say who. */
const DID: Partial<Record<StaffNotificationType, string>> = {
  NEW_BOOKING: 'booked',
  BOOKING_MODIFIED: 'moved their visit',
  BOOKING_CANCELLED: 'cancelled',
};

async function stylistOf(businessId: string, userId: string) {
  return prisma.staff.findFirst({
    where: { businessId, userId },
    select: { id: true },
  });
}

function unreadOf(businessId: string, staffId: string) {
  return prisma.staffNotification.count({
    where: { businessId, staffId, isRead: false },
  });
}

/** The unread count for the header's bell, or null for a non-stylist. */
export async function unreadNotices(
  businessId: string,
  userId: string
): Promise<number | null> {
  const stylist = await stylistOf(businessId, userId);
  return stylist ? unreadOf(businessId, stylist.id) : null;
}

/** What a booking wrote beside its notification, read defensively. */
function bookingOf(metadata: unknown) {
  const fields =
    metadata && typeof metadata === 'object'
      ? (metadata as Record<string, unknown>)
      : {};
  const instant =
    typeof fields.dateTime === 'string' ? new Date(fields.dateTime) : null;
  return {
    at: instant && !Number.isNaN(instant.getTime()) ? instant : null,
    client: typeof fields.clientName === 'string' ? fields.clientName : null,
    services: Array.isArray(fields.services)
      ? fields.services.filter(
          (name): name is string => typeof name === 'string'
        )
      : [],
  };
}

export async function listNotices(
  businessId: string,
  userId: string
): Promise<{ unread: number; notices: StaffNotice[] } | null> {
  const stylist = await stylistOf(businessId, userId);
  if (!stylist) return null;
  const [business, rows, unread] = await Promise.all([
    prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { timezone: true },
    }),
    prisma.staffNotification.findMany({
      where: { businessId, staffId: stylist.id },
      orderBy: { createdAt: 'desc' },
      take: LATEST,
      select: {
        id: true,
        type: true,
        message: true,
        createdAt: true,
        isRead: true,
        metadata: true,
      },
    }),
    unreadOf(businessId, stylist.id),
  ]);
  return {
    unread,
    notices: rows.map(row => {
      const { at, client, services } = bookingOf(row.metadata);
      const when = at
        ? DateTime.fromJSDate(at)
            .setZone(business.timezone)
            .toFormat("ccc, LLL d 'at' h:mm a")
        : null;
      const did = client && DID[row.type];
      return {
        id: row.id,
        headline: did ? `${client} ${did}` : row.message,
        detail: did
          ? [services.join(', '), when].filter(Boolean).join(' · ')
          : null,
        createdAt: row.createdAt.toISOString(),
        isRead: row.isRead,
        date: at ? dateKeyIn(at, business.timezone) : null,
      };
    }),
  };
}

/**
 * Marks some, or all, of the caller's own notifications read; ids that
 * aren't theirs match nothing. Returns what is still unread.
 */
export async function markNoticesRead(
  businessId: string,
  userId: string,
  which: string[] | 'all'
): Promise<number | null> {
  const stylist = await stylistOf(businessId, userId);
  if (!stylist) return null;
  await prisma.staffNotification.updateMany({
    where: {
      businessId,
      staffId: stylist.id,
      isRead: false,
      ...(which === 'all' ? {} : { id: { in: which } }),
    },
    data: { isRead: true },
  });
  return unreadOf(businessId, stylist.id);
}
