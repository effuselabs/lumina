import { earliestStart, onlineNoticeHours } from '@/lib/booking/booking-rules';
import {
  clockTime,
  startTimes,
  withinWindows,
} from '@/lib/calendar/working-hours';
import { prisma } from '@/lib/prisma';
import { DateTime } from 'luxon';
import {
  businessDayBounds,
  businessTimeToInstant,
  dateKeyIn,
  minutesIntoBusinessDay,
} from './business-time';
import { type VisitPart, busyTimes, moveParts } from './visit-parts';
import { workingDay } from './working-day';

/**
 * The times a visit can start (#303): inside a stylist's working day, clear
 * of what they have booked, and not sooner than the rules allow. The booking
 * page and the desk list from here, and `bookVisit` refuses by the same
 * rules, so a time that is offered can be booked. Nothing is cached: a day
 * is a handful of reads, and a listing that lags a change is wrong.
 */

interface Wanted {
  businessId: string;
  serviceIds: string[];
  /** One stylist; anyone who does every service when left out. */
  staffId?: string;
  /**
   * Whose rules the times follow (`booking-engine.ts`). At the desk,
   * services and stylists not offered online count, and there is no notice.
   */
  rules?: 'online' | 'desk';
  /** For tests: the moment of asking. */
  now?: Date;
}

export interface OpenTime {
  startTime: Date;
  endTime: Date;
  staffId: string;
  staffName: string;
  isAvailable: true;
  totalDuration: number;
  totalPrice: number;
  services: { id: string; name: string; duration: number; price: number }[];
}

/** What stays the same from one day to the next. */
async function plan({
  businessId,
  serviceIds,
  staffId,
  rules = 'online',
  now = new Date(),
}: Wanted) {
  const online = rules === 'online';
  const [business, menu, staff] = await Promise.all([
    prisma.business.findUnique({
      where: { id: businessId },
      select: {
        timezone: true,
        bookingEnabled: true,
        onlineBooking: true,
        publicBookingConfig: { select: { minimumNoticeHours: true } },
      },
    }),
    prisma.service.findMany({
      where: {
        id: { in: serviceIds },
        businessId,
        isActive: true,
        ...(online && { isOnline: true }),
      },
      select: { id: true, name: true, duration: true, price: true },
    }),
    prisma.staff.findMany({
      where: {
        businessId,
        isActive: true,
        ...(online && { acceptsOnlineBookings: true }),
        ...(staffId && { id: staffId }),
        AND: serviceIds.map(serviceId => ({
          services: { some: { serviceId } },
        })),
      },
      select: {
        id: true,
        displayName: true,
        services: {
          where: { serviceId: { in: serviceIds } },
          select: { serviceId: true, customPrice: true },
        },
      },
      orderBy: { displayName: 'asc' },
    }),
  ]);
  if (!business) throw new Error('Business not found');
  if (online && (!business.bookingEnabled || !business.onlineBooking)) {
    throw new Error('Online booking is not enabled for this business');
  }
  if (menu.length === 0 || menu.length !== new Set(serviceIds).size) {
    throw new Error('One or more services can’t be booked');
  }

  // Each stylist with the visit as they charge for it (#222): their own price
  // for a service wins over the menu's, as it does when it is booked.
  const priced = staff.map(({ services: own, ...person }) => {
    const services = menu.map(service => ({
      ...service,
      price: Number(
        own.find(({ serviceId }) => serviceId === service.id)?.customPrice ??
          service.price
      ),
    }));
    return {
      ...person,
      services,
      price: services.reduce((sum, service) => sum + service.price, 0),
    };
  });
  // For anyone, a time two could take goes to whoever charges least for it.
  priced.sort((a, b) => a.price - b.price);
  return {
    businessId,
    timezone: business.timezone,
    staff: priced,
    minutes: menu.reduce((sum, service) => sum + service.duration, 0),
    earliest: earliestStart(
      rules,
      now,
      onlineNoticeHours(business.publicBookingConfig)
    ),
    /** Asked for anyone, a time is offered once, with the first one free. */
    onceEach: !staffId,
  };
}

async function timesOn(
  { businessId, timezone, staff, ...visit }: Awaited<ReturnType<typeof plan>>,
  date: string
): Promise<OpenTime[]> {
  const { startOfDay, endOfDay } = businessDayBounds(date, timezone);
  if (staff.length === 0 || endOfDay < visit.earliest) return [];
  const staffIds = staff.map(person => person.id);
  const [{ stylists }, busy] = await Promise.all([
    workingDay(businessId, date, staffIds),
    busyTimes(prisma, {
      businessId,
      staffIds,
      from: startOfDay,
      until: endOfDay,
    }),
  ]);

  const taken = new Set<number>();
  return staff
    .flatMap(person => {
      const theirs = busy.filter(part => part.staffId === person.id);
      return startTimes(stylists.get(person.id) ?? [], visit.minutes).flatMap(
        start => {
          const startTime = businessTimeToInstant(
            date,
            clockTime(start),
            timezone
          );
          const endTime = new Date(startTime.getTime() + visit.minutes * 60000);
          const clash = theirs.some(
            part => part.startTime < endTime && part.endTime > startTime
          );
          if (clash || startTime < visit.earliest) return [];
          if (visit.onceEach) {
            if (taken.has(start)) return [];
            taken.add(start);
          }
          return [
            {
              startTime,
              endTime,
              staffId: person.id,
              staffName: person.displayName,
              isAvailable: true as const,
              totalDuration: visit.minutes,
              totalPrice: person.price,
              services: person.services,
            },
          ];
        }
      );
    })
    .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
}

/** Every time on one day, a `YYYY-MM-DD` on the salon's calendar. */
export async function openTimes(
  wanted: Wanted & { date: string }
): Promise<OpenTime[]> {
  return timesOn(await plan(wanted), wanted.date);
}

const DAYS_AHEAD = 14;
const OFFERED = 6;

/** The first few times in the two weeks after a day that has none. */
export async function nextTimes(
  wanted: Wanted & { date: string }
): Promise<OpenTime[]> {
  const visit = await plan(wanted);
  const found: OpenTime[] = [];
  if (visit.staff.length === 0) return found;
  for (let ahead = 1; ahead <= DAYS_AHEAD && found.length < OFFERED; ahead++) {
    const date = DateTime.fromISO(wanted.date, { zone: 'utc' })
      .plus({ days: ahead })
      .toFormat('yyyy-MM-dd');
    // Every other one, so six times cover more than an hour and a half.
    found.push(
      ...(await timesOn(visit, date)).filter((_, index) => index % 2 === 0)
    );
  }
  return found.slice(0, OFFERED);
}

const HOURS_EITHER_SIDE = 4;

/** The times nearest one that has just been taken, on the same day. */
export async function timesNear(
  wanted: Wanted & { startTime: Date }
): Promise<OpenTime[]> {
  const visit = await plan(wanted);
  const away = ({ startTime }: OpenTime) =>
    Math.abs(startTime.getTime() - wanted.startTime.getTime());
  return (await timesOn(visit, dateKeyIn(wanted.startTime, visit.timezone)))
    .filter(time => away(time) <= HOURS_EITHER_SIDE * 60 * 60 * 1000)
    .sort((a, b) => away(a) - away(b))
    .slice(0, OFFERED);
}

/** A booked visit, as finding it another time needs it. */
export interface MovableVisit {
  id: string;
  businessId: string;
  staffId: string;
  startTime: Date;
  endTime: Date;
  parts: VisitPart[];
}

/**
 * The times on one day a client can move their visit to (#84): with the
 * stylist it has, for as long as it takes, with the notice a new booking
 * needs. A second stylist on it has to be working and free as well.
 */
export async function timesToMove(
  visit: MovableVisit,
  date: string,
  now: Date = new Date()
): Promise<{ startTime: Date; endTime: Date }[]> {
  const { businessId } = visit;
  const { timezone, publicBookingConfig } =
    await prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: {
        timezone: true,
        publicBookingConfig: { select: { minimumNoticeHours: true } },
      },
    });
  const earliest = earliestStart(
    'online',
    now,
    onlineNoticeHours(publicBookingConfig)
  );
  const { startOfDay, endOfDay } = businessDayBounds(date, timezone);
  if (endOfDay < earliest) return [];

  const staffIds = [...new Set(visit.parts.map(part => part.staffId))];
  const [{ stylists }, busy] = await Promise.all([
    workingDay(businessId, date, staffIds),
    busyTimes(prisma, {
      businessId,
      staffIds,
      from: startOfDay,
      until: endOfDay,
      except: visit.id,
    }),
  ]);
  const free = ({ staffId, startTime, endTime }: VisitPart) =>
    withinWindows(
      stylists.get(staffId) ?? [],
      minutesIntoBusinessDay(startTime, timezone),
      minutesIntoBusinessDay(startTime, timezone) +
        (endTime.getTime() - startTime.getTime()) / 60_000
    ) &&
    !busy.some(
      other =>
        other.staffId === staffId &&
        other.startTime < endTime &&
        other.endTime > startTime
    );

  const length = visit.endTime.getTime() - visit.startTime.getTime();
  return startTimes(stylists.get(visit.staffId) ?? [], length / 60_000)
    .map(start => businessTimeToInstant(date, clockTime(start), timezone))
    .filter(
      startTime =>
        startTime >= earliest &&
        // Where it already is isn't a move.
        startTime.getTime() !== visit.startTime.getTime() &&
        moveParts(visit.parts, { startTime }).every(free)
    )
    .map(startTime => ({
      startTime,
      endTime: new Date(startTime.getTime() + length),
    }));
}
