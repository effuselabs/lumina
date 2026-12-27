import { salonToday } from '@/lib/booking/booking-days';
import { visitWhen } from '@/lib/clients/client-lines';
import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import type { Prisma } from '@prisma/client';
import { clientSearchWhere } from './client-search';
import { visitName } from './visit-name';

/**
 * The dashboard's search (#105): clients, their visits, services and the
 * team, from the ⌘K palette. Every query is scoped by a business id the
 * caller has already proved they belong to.
 */

export interface SearchResults {
  clients: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string | null;
  }[];
  /** The matching clients' visits, upcoming first, then the latest past. */
  visits: {
    id: string;
    /** An instant, as ISO. */
    at: string;
    /** `YYYY-MM-DD` at the salon, for the calendar's address. */
    date: string;
    /** "Sat, Dec 12, 2:30 PM" on the salon's clock. */
    when: string;
    firstName: string;
    lastName: string;
    stylist: string;
    services: string[];
  }[];
  services: { id: string; name: string; category: string | null }[];
  staff: { id: string; name: string; title: string | null }[];
}

const EACH = 5;
const clean = (text: string) => InputSanitizer.sanitizeString(text);

const visitSelect = {
  id: true,
  startTime: true,
  clientName: true,
  client: { select: { firstName: true, lastName: true } },
  staff: { select: { displayName: true } },
  services: {
    orderBy: { serviceOrder: 'asc' },
    select: { serviceName: true },
  },
} satisfies Prisma.AppointmentSelect;

export async function dashboardSearch(
  businessId: string,
  query: string,
  timezone: string,
  now: Date = new Date()
): Promise<SearchResults> {
  const words = query.trim();
  const clientWhere = await clientSearchWhere(businessId, words);
  if (!clientWhere) return { clients: [], visits: [], services: [], staff: [] };
  const contains = { contains: words, mode: 'insensitive' as const };

  const [clients, services, staff] = await Promise.all([
    prisma.client.findMany({
      where: clientWhere,
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      take: EACH,
      select: { id: true, firstName: true, lastName: true, phone: true },
    }),
    prisma.service.findMany({
      where: { businessId, isActive: true, name: contains },
      orderBy: { name: 'asc' },
      take: EACH,
      select: { id: true, name: true, category: true },
    }),
    prisma.staff.findMany({
      where: { businessId, displayName: contains },
      orderBy: { displayName: 'asc' },
      take: EACH,
      select: { id: true, displayName: true, title: true },
    }),
  ]);

  const ids = clients.map(client => client.id);
  const visitWhere = {
    businessId,
    // Theirs, or booked in this name without being on file under it (#273).
    OR: [{ clientId: { in: ids } }, { clientName: contains }],
    status: { notIn: ['CANCELLED'] },
  } satisfies Prisma.AppointmentWhereInput;
  const [ahead, behind] = await Promise.all([
    prisma.appointment.findMany({
      where: { ...visitWhere, startTime: { gte: now } },
      orderBy: { startTime: 'asc' },
      take: EACH,
      select: visitSelect,
    }),
    prisma.appointment.findMany({
      where: { ...visitWhere, startTime: { lt: now } },
      orderBy: { startTime: 'desc' },
      take: EACH,
      select: visitSelect,
    }),
  ]);

  return {
    clients: clients.map(client => ({
      id: client.id,
      firstName: clean(client.firstName),
      lastName: clean(client.lastName),
      phone: client.phone,
    })),
    visits: [...ahead, ...behind].slice(0, EACH).map(visit => ({
      id: visit.id,
      at: visit.startTime.toISOString(),
      date: salonToday(timezone, visit.startTime),
      when: visitWhen(visit.startTime.toISOString(), timezone),
      firstName: clean(visitName(visit).firstName),
      lastName: clean(visitName(visit).lastName),
      stylist: clean(visit.staff.displayName),
      services: visit.services.map(each => clean(each.serviceName)),
    })),
    services: services.map(service => ({
      id: service.id,
      name: clean(service.name),
      category: service.category ? clean(service.category) : null,
    })),
    staff: staff.map(stylist => ({
      id: stylist.id,
      name: clean(stylist.displayName),
      title: stylist.title ? clean(stylist.title) : null,
    })),
  };
}

/** The salon's timezone, for the calendar dates the results link to. */
export async function salonTimezone(businessId: string): Promise<string> {
  const salon = await prisma.business.findUnique({
    where: { id: businessId },
    select: { timezone: true },
  });
  return salon?.timezone ?? 'UTC';
}
