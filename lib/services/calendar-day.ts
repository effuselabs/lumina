import { salonToday } from '@/lib/booking/booking-days';
import type { ClockWindow } from '@/lib/calendar/working-hours';
import { healthLines, seesHealth } from '@/lib/clients/health';
import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import type { AppointmentStatus } from '@prisma/client';
import { businessDayBounds, minutesIntoBusinessDay } from './business-time';
import { type SeenAway, type Viewer, awayAsSeenBy } from './time-away';
import { VISIT_PARTS } from './visit-parts';
import { workingDay } from './working-day';
import { nameOnFile, visitName } from './visit-name';

/**
 * One day of the salon's calendar (#160), laid out on the salon's own clock:
 * every time is minutes past the salon's midnight, so the browser never
 * converts a zone. Scoped by a business id the route has already proved the
 * caller belongs to.
 */

interface CalendarService {
  id: string;
  name: string;
  /** The menu's category, which picks the block's tint. */
  category: string;
  duration: number;
  price: number;
}

/** One stretch of a visit that holds a stylist's time (#277). */
export interface CalendarPart extends ClockWindow {
  staffId: string;
}

export interface CalendarVisit {
  id: string;
  /** Whose visit it is; `parts` says whose time it holds, and when. */
  staffId: string;
  /** Minutes past the salon's midnight. */
  start: number;
  end: number;
  parts: CalendarPart[];
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  /** When the client arrived, or null. */
  checkedInAt: string | null;
  /** Payment has been recorded for it (#267). */
  paid: boolean;
  client: {
    id: string | null;
    firstName: string;
    lastName: string;
    /** As booked (#273). */
    name: string;
    /** Their client record's name, when it isn't the one booked. */
    onFile: string | null;
    phone: string | null;
    email: string | null;
  };
  services: CalendarService[];
  totalPrice: number;
  notes: string | null;
  /** Allergies and health, for a viewer who sees them (`seesHealth`). */
  health: string | null;
}

interface CalendarStylist {
  id: string;
  displayName: string;
  /** When they work that day; empty when they don't. */
  windows: ClockWindow[];
  /** The services they do, so a drop on their column can be checked. */
  serviceIds: string[];
}

export interface CalendarDay {
  /** `YYYY-MM-DD` on the salon's calendar. */
  date: string;
  today: string;
  timezone: string;
  /** The salon's hours that day, or null when it is closed. */
  salon: ClockWindow | null;
  /** Set when the date has hours of its own, such as a holiday (#270). */
  special: { name: string | null } | null;
  /** The rows the grid draws: the hours, widened to whatever is booked. */
  span: ClockWindow;
  /** Minutes past midnight now, when `date` is today. */
  now: number | null;
  /** The salon's categories in a fixed order: a category's tint is its place here. */
  categories: string[];
  stylists: CalendarStylist[];
  /** The viewer's own column, when they have one. */
  own: string | null;
  /** Days off, breaks and blocked time, as this viewer may see them. */
  away: SeenAway[];
  visits: CalendarVisit[];
}

/** Shown before the first booking, when the salon is closed that day. */
const QUIET_DAY: ClockWindow = { start: 9 * 60, end: 17 * 60 };
const HOUR = 60;

/** Statuses the calendar leaves off: the slot is free again. */
const HIDDEN: AppointmentStatus[] = ['CANCELLED'];

const UNCATEGORISED = 'Services';

/** Whole hours around the salon's hours and every visit. */
export function daySpan(
  salon: ClockWindow | null,
  visits: { start: number; end: number }[]
): ClockWindow {
  const base = salon ?? (visits.length ? null : QUIET_DAY);
  const starts = visits.map(visit => visit.start);
  const ends = visits.map(visit => visit.end);
  if (base) {
    starts.push(base.start);
    ends.push(base.end);
  }
  const start = Math.max(0, Math.floor(Math.min(...starts) / HOUR) * HOUR);
  const end = Math.min(24 * HOUR, Math.ceil(Math.max(...ends) / HOUR) * HOUR);
  return { start, end };
}

export async function calendarDay(
  businessId: string,
  date: string,
  viewer: Viewer,
  now: Date = new Date()
): Promise<CalendarDay> {
  const business = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { timezone: true },
  });
  const timezone = business.timezone;
  const { startOfDay, endOfDay } = businessDayBounds(date, timezone);

  const [{ salon, special, stylists, away }, staff, menu, appointments] =
    await Promise.all([
      workingDay(businessId, date),
      prisma.staff.findMany({
        where: {
          businessId,
          OR: [
            { isActive: true },
            // Someone who has left still shows on a day they had clients.
            {
              appointmentParts: {
                some: { startTime: { gte: startOfDay, lte: endOfDay } },
              },
            },
          ],
        },
        select: {
          id: true,
          userId: true,
          displayName: true,
          services: { select: { serviceId: true } },
        },
        orderBy: { displayName: 'asc' },
      }),
      prisma.service.findMany({
        where: { businessId },
        select: { category: true },
        distinct: ['category'],
      }),
      prisma.appointment.findMany({
        where: {
          businessId,
          startTime: { gte: startOfDay, lte: endOfDay },
          status: { notIn: HIDDEN },
        },
        select: {
          id: true,
          staffId: true,
          startTime: true,
          endTime: true,
          status: true,
          checkedInAt: true,
          totalPrice: true,
          notes: true,
          health: true,
          parts: VISIT_PARTS,
          sales: { where: { voidedAt: null }, select: { id: true } },
          clientName: true,
          clientPhone: true,
          clientEmail: true,
          client: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
              health: true,
            },
          },
          services: {
            select: {
              serviceId: true,
              serviceName: true,
              duration: true,
              price: true,
              service: { select: { category: true } },
            },
            orderBy: { serviceOrder: 'asc' },
          },
        },
        orderBy: { startTime: 'asc' },
      }),
    ]);

  const clean = (value: string) => InputSanitizer.sanitizeString(value);
  const today = salonToday(timezone, now);
  const own = staff.find(person => person.userId === viewer.userId)?.id ?? null;

  const visits: CalendarVisit[] = appointments.map(appointment => {
    const start = minutesIntoBusinessDay(appointment.startTime, timezone);
    const minutesIn = (at: Date) =>
      start +
      Math.round((at.getTime() - appointment.startTime.getTime()) / 60000);
    const client = appointment.client;
    const name = visitName(appointment);
    const onFile = nameOnFile(appointment);
    return {
      id: appointment.id,
      staffId: appointment.staffId,
      start,
      end: minutesIn(appointment.endTime),
      parts: appointment.parts.map(part => ({
        staffId: part.staffId,
        start: minutesIn(part.startTime),
        end: minutesIn(part.endTime),
      })),
      startTime: appointment.startTime.toISOString(),
      endTime: appointment.endTime.toISOString(),
      status: appointment.status,
      checkedInAt: appointment.checkedInAt?.toISOString() ?? null,
      paid: appointment.sales.length > 0,
      client: {
        id: client?.id ?? null,
        firstName: clean(name.firstName),
        lastName: clean(name.lastName),
        name: clean(name.full),
        onFile: onFile && clean(onFile),
        phone: client?.phone ?? appointment.clientPhone,
        email: client?.email ?? appointment.clientEmail,
      },
      services: appointment.services.map(service => ({
        id: service.serviceId,
        name: clean(service.serviceName),
        category: service.service.category
          ? clean(service.service.category)
          : UNCATEGORISED,
        duration: service.duration,
        price: Number(service.price),
      })),
      totalPrice: Number(appointment.totalPrice),
      notes: appointment.notes ? clean(appointment.notes) : null,
      health: seesHealth(
        viewer.role,
        own !== null &&
          (appointment.staffId === own ||
            appointment.parts.some(part => part.staffId === own))
      )
        ? healthLines(client?.health, appointment.health)
        : null,
    };
  });

  const categories = [
    ...new Set(
      menu.map(service =>
        service.category ? clean(service.category) : UNCATEGORISED
      )
    ),
  ].sort((a, b) => a.localeCompare(b));

  return {
    date,
    today,
    timezone,
    salon,
    special: special && { name: special.name && clean(special.name) },
    span: daySpan(salon, visits),
    now: date === today ? minutesIntoBusinessDay(now, timezone) : null,
    categories,
    // Their own column first; everyone else by name.
    stylists: [
      ...staff.filter(person => person.id === own),
      ...staff.filter(person => person.id !== own),
    ].map(person => ({
      id: person.id,
      displayName: clean(person.displayName),
      windows: stylists.get(person.id) ?? [],
      serviceIds: person.services.map(service => service.serviceId),
    })),
    own,
    away: awayAsSeenBy(away, viewer.role, own),
    visits,
  };
}
