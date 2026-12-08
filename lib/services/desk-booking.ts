import { salonToday } from '@/lib/booking/booking-days';
import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import type { Prisma } from '@prisma/client';
import { canBookAnyTime } from '@/lib/booking/booking-rules';
import { businessTimeToInstant } from './business-time';
import type { BookableService } from './public-booking-catalogue';
import { RealTimeAvailabilityService } from './real-time-availability-service';
import { holdsSlot } from './staff-schedule-lock';

/**
 * What the front desk's booking sheet reads (#159). Everything is scoped by
 * a business id the route has already proved the caller belongs to.
 */

/** The salon as the sheet needs it, and the whole menu as staff see it. */
export interface DeskCatalogue {
  salon: {
    id: string;
    name: string;
    timezone: string;
    currency: string;
    /** `YYYY-MM-DD`, the salon's today. */
    today: string;
    maxServices: number;
  };
  /**
   * Every active service someone active can do: online or not, by stylists
   * who take online bookings or not. The desk is not the website.
   */
  services: BookableService[];
  staff: { id: string; displayName: string }[];
  /** Whether this person may book outside a stylist's hours. */
  canBookAnyTime: boolean;
}

const deskStaff = {
  staff: { isActive: true },
} satisfies Prisma.StaffServiceWhereInput;

export async function deskCatalogue(
  businessId: string,
  role: string,
  now: Date = new Date()
): Promise<DeskCatalogue> {
  const [business, services, staff] = await Promise.all([
    prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        timezone: true,
        currency: true,
        publicBookingConfig: { select: { maxServicesPerBooking: true } },
      },
    }),
    prisma.service.findMany({
      where: { businessId, isActive: true, staff: { some: deskStaff } },
      select: {
        id: true,
        name: true,
        description: true,
        category: true,
        price: true,
        duration: true,
        staff: {
          where: deskStaff,
          select: { staff: { select: { id: true, displayName: true } } },
        },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    }),
    prisma.staff.findMany({
      where: { businessId, isActive: true },
      select: { id: true, displayName: true },
      orderBy: { displayName: 'asc' },
    }),
  ]);

  const clean = InputSanitizer.sanitizeString.bind(InputSanitizer);
  return {
    salon: {
      id: business.id,
      name: clean(business.name),
      timezone: business.timezone,
      currency: business.currency,
      today: salonToday(business.timezone, now),
      maxServices: business.publicBookingConfig?.maxServicesPerBooking ?? 3,
    },
    services: services.map(service => ({
      id: service.id,
      name: clean(service.name),
      description: service.description ? clean(service.description) : null,
      category: service.category ? clean(service.category) : 'Services',
      price: Number(service.price),
      duration: service.duration,
      staff: service.staff.map(({ staff: person }) => ({
        id: person.id,
        displayName: clean(person.displayName),
      })),
    })),
    staff: staff.map(person => ({
      id: person.id,
      displayName: clean(person.displayName),
    })),
    canBookAnyTime: canBookAnyTime(role),
  };
}

/** A time the sheet offers. */
export interface DeskSlot {
  startTime: string;
  endTime: string;
  staffId: string;
  staffName: string;
  /** False only for the extra times "Any time" adds. */
  inHours: boolean;
}

/** The span "Any time" lays out, on the salon's clock. */
const ANY_TIME_FROM = '06:00';
const ANY_TIME_UNTIL = '23:00';

const QUARTER_HOUR = 15 * 60 * 1000;

/**
 * The times to offer on one day. Inside hours, the same listing `/book` uses
 * with the desk's rules. With `anyTime`, for one stylist, every quarter hour
 * from 06:00 to 23:00 that has not started and does not overlap something
 * already booked, each marked with whether it is inside their hours.
 */
export async function deskSlots(request: {
  businessId: string;
  serviceIds: string[];
  date: string;
  staffId?: string;
  anyTime?: boolean;
  now?: Date;
}): Promise<DeskSlot[]> {
  const listing = await RealTimeAvailabilityService.getAvailableSlots({
    businessId: request.businessId,
    serviceIds: request.serviceIds,
    date: new Date(request.date),
    staffId: request.staffId,
    rules: 'desk',
    includeNextAvailableDate: false,
  });
  const inHours: DeskSlot[] = listing.slots.map(slot => ({
    startTime: slot.startTime.toISOString(),
    endTime: slot.endTime.toISOString(),
    staffId: slot.staffId,
    staffName: slot.staffName,
    inHours: true,
  }));
  if (!request.anyTime || !request.staffId) return inHours;

  const staffId = request.staffId;
  const [{ timezone }, stylist, services] = await Promise.all([
    prisma.business.findUniqueOrThrow({
      where: { id: request.businessId },
      select: { timezone: true },
    }),
    prisma.staff.findFirst({
      where: { id: staffId, businessId: request.businessId, isActive: true },
      select: { displayName: true },
    }),
    prisma.service.findMany({
      where: { id: { in: request.serviceIds }, businessId: request.businessId },
      select: { duration: true },
    }),
  ]);
  if (!stylist) return [];
  const length =
    services.reduce((sum, service) => sum + service.duration, 0) * 60 * 1000;

  const from = businessTimeToInstant(request.date, ANY_TIME_FROM, timezone);
  const until = businessTimeToInstant(request.date, ANY_TIME_UNTIL, timezone);
  const booked = (
    await prisma.appointment.findMany({
      where: {
        businessId: request.businessId,
        staffId,
        startTime: { lt: until },
        endTime: { gt: from },
      },
      select: { startTime: true, endTime: true, status: true },
    })
  ).filter(appointment => holdsSlot(appointment.status));

  const now = (request.now ?? new Date()).getTime();
  const earliest = Math.floor(now / QUARTER_HOUR) * QUARTER_HOUR;
  const listed = new Set(inHours.map(slot => slot.startTime));
  const slots: DeskSlot[] = [];
  for (
    let start = from.getTime();
    start + length <= until.getTime();
    start += QUARTER_HOUR
  ) {
    if (start < earliest) continue;
    const end = start + length;
    const clash = booked.some(
      appointment =>
        appointment.startTime.getTime() < end &&
        appointment.endTime.getTime() > start
    );
    if (clash) continue;
    const startTime = new Date(start).toISOString();
    slots.push({
      startTime,
      endTime: new Date(end).toISOString(),
      staffId,
      staffName: InputSanitizer.sanitizeString(stylist.displayName),
      inHours: listed.has(startTime),
    });
  }
  return slots;
}

/** A client the desk can book for. */
export interface DeskClient {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  /** The last visit's start, so two Sarah Lees can be told apart. */
  lastVisit: string | null;
}

/**
 * Up to `limit` clients matching what was typed: every word must match the
 * start of a first name, a last name or an email, or appear in the phone
 * number's digits. "sar le" finds Sarah Lee; "4155" finds her by phone.
 */
export async function findDeskClients(
  businessId: string,
  query: string,
  limit = 8
): Promise<DeskClient[]> {
  const words = query.trim().split(/\s+/).filter(Boolean).slice(0, 4);
  if (words.length === 0) return [];

  // Phones are stored as typed — "(555) 123-4567" — so digits are compared
  // with everything else stripped, which Prisma's filters cannot say.
  const phoneMatches = async (digits: string) =>
    (
      await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM clients
        WHERE "businessId" = ${businessId}
          AND regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
        LIMIT 50`
    ).map(row => row.id);

  const conditions: Prisma.ClientWhereInput[] = await Promise.all(
    words.map(async word => {
      const digits = word.replace(/\D/g, '');
      const byPhone =
        digits.length >= 3 &&
        digits.length === word.replace(/[\s()+.-]/g, '').length
          ? [{ id: { in: await phoneMatches(digits) } }]
          : [];
      return {
        OR: [
          { firstName: { startsWith: word, mode: 'insensitive' as const } },
          { lastName: { startsWith: word, mode: 'insensitive' as const } },
          { email: { startsWith: word, mode: 'insensitive' as const } },
          ...byPhone,
        ],
      };
    })
  );

  const clients = await prisma.client.findMany({
    where: { businessId, AND: conditions },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      appointments: {
        where: { businessId },
        orderBy: { startTime: 'desc' },
        take: 1,
        select: { startTime: true },
      },
    },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
    take: limit,
  });

  return clients.map(client => ({
    id: client.id,
    firstName: InputSanitizer.sanitizeString(client.firstName),
    lastName: InputSanitizer.sanitizeString(client.lastName),
    email: client.email,
    phone: client.phone,
    lastVisit: client.appointments[0]?.startTime.toISOString() ?? null,
  }));
}
