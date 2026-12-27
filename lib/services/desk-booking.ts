import { salonToday } from '@/lib/booking/booking-days';
import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import type { Prisma } from '@prisma/client';
import { canBookAnyTime } from '@/lib/booking/booking-rules';
import { withinWindows } from '@/lib/calendar/working-hours';
import { businessTimeToInstant, minutesIntoBusinessDay } from './business-time';
import { clientSearchWhere } from './client-search';
import type { BookableService } from './public-booking-catalogue';
import { openTimes } from './open-times';
import { busyTimes } from './visit-parts';
import { workingDay } from './working-day';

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
          select: {
            customPrice: true,
            staff: { select: { id: true, displayName: true } },
          },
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
      staff: service.staff.map(({ staff: person, customPrice }) => ({
        id: person.id,
        displayName: clean(person.displayName),
        price: Number(customPrice ?? service.price),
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
  /** Someone is booked then: only "Any time" lists these (#274). */
  taken: boolean;
}

/** The span "Any time" lays out, on the salon's clock. */
const ANY_TIME_FROM = '06:00';
const ANY_TIME_UNTIL = '23:00';

const QUARTER_HOUR = 15 * 60 * 1000;

/**
 * The times to offer on one day. Inside hours, the same listing `/book` uses
 * with the desk's rules. With `anyTime`, for one stylist, every quarter hour
 * from 06:00 to 23:00 that has not started, each marked with whether it is
 * inside their hours and whether someone is already booked then.
 */
export async function deskSlots(request: {
  businessId: string;
  serviceIds: string[];
  date: string;
  staffId?: string;
  anyTime?: boolean;
  now?: Date;
}): Promise<DeskSlot[]> {
  const times = await openTimes({
    businessId: request.businessId,
    serviceIds: request.serviceIds,
    date: request.date,
    staffId: request.staffId,
    rules: 'desk',
    now: request.now,
  });
  const inHours: DeskSlot[] = times.map(slot => ({
    startTime: slot.startTime.toISOString(),
    endTime: slot.endTime.toISOString(),
    staffId: slot.staffId,
    staffName: slot.staffName,
    inHours: true,
    taken: false,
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
  const [booked, { stylists }] = await Promise.all([
    busyTimes(prisma, {
      businessId: request.businessId,
      staffIds: [staffId],
      from,
      until,
    }),
    workingDay(request.businessId, request.date, [staffId]),
  ]);

  const now = (request.now ?? new Date()).getTime();
  const earliest = Math.floor(now / QUARTER_HOUR) * QUARTER_HOUR;
  const windows = stylists.get(staffId) ?? [];
  const slots: DeskSlot[] = [];
  for (
    let start = from.getTime();
    start + length <= until.getTime();
    start += QUARTER_HOUR
  ) {
    if (start < earliest) continue;
    const end = start + length;
    const taken = booked.some(
      appointment =>
        appointment.startTime.getTime() < end &&
        appointment.endTime.getTime() > start
    );
    const startTime = new Date(start).toISOString();
    slots.push({
      startTime,
      endTime: new Date(end).toISOString(),
      staffId,
      staffName: InputSanitizer.sanitizeString(stylist.displayName),
      inHours: withinWindows(
        windows,
        minutesIntoBusinessDay(new Date(start), timezone),
        minutesIntoBusinessDay(new Date(start), timezone) + length / 60_000
      ),
      taken,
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
 * Up to `limit` clients matching what was typed, the way
 * `clientSearchWhere` matches them.
 */
export async function findDeskClients(
  businessId: string,
  query: string,
  limit = 8
): Promise<DeskClient[]> {
  const where = await clientSearchWhere(businessId, query);
  if (!where) return [];

  const clients = await prisma.client.findMany({
    where,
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
