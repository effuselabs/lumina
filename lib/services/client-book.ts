import { seesHealth } from '@/lib/clients/health';
import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import { canSeeTakings } from '@/lib/calendar/today';
import { privateCard } from '@/lib/device/private-view';
import type {
  AppointmentStatus,
  BusinessRole,
  ConsentSource,
  Prisma,
} from '@prisma/client';
import { clientSearchWhere } from './client-search';
import { nameOnFile, visitName } from './visit-name';

/**
 * The salon's client book (#164): everyone who has booked or been booked,
 * A to Z by first name, the way a salon says them, with when each was last
 * in and when they are next due. Scoped by a business id the caller has
 * already proved they belong to.
 */

/** A visit, as a line in a list. */
interface ClientVisit {
  /** An instant, as ISO. */
  at: string;
  stylist: string;
}

export interface ClientRow {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  /** Visits that happened: past, and neither cancelled nor missed. */
  visits: number;
  lastVisit: ClientVisit | null;
  nextVisit: ClientVisit | null;
}

export interface ClientBookPage {
  clients: ClientRow[];
  /** How many match, across every page. */
  total: number;
}

const CLIENT_PAGE = 60;

const happened = (now: Date) =>
  ({
    startTime: { lt: now },
    status: { notIn: ['CANCELLED', 'NO_SHOW'] },
  }) satisfies Prisma.AppointmentWhereInput;

const upcoming = (now: Date) =>
  ({
    startTime: { gte: now },
    status: { in: ['SCHEDULED', 'CONFIRMED'] },
  }) satisfies Prisma.AppointmentWhereInput;

const clean = (text: string) => InputSanitizer.sanitizeString(text);

export async function clientBook(
  businessId: string,
  options: { query?: string; shown?: number; now?: Date } = {}
): Promise<ClientBookPage> {
  const now = options.now ?? new Date();
  const where = (options.query
    ? await clientSearchWhere(businessId, options.query)
    : null) ?? { businessId };

  const [total, clients] = await Promise.all([
    prisma.client.count({ where }),
    prisma.client.findMany({
      where,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        email: true,
        _count: {
          select: { appointments: { where: { businessId, ...happened(now) } } },
        },
      },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
      skip: options.shown ?? 0,
      take: CLIENT_PAGE,
    }),
  ]);

  const ids = clients.map(client => client.id);
  // One row a client: `distinct` keeps the first in the order asked for.
  const visitsOf = (
    when: Prisma.AppointmentWhereInput,
    order: 'asc' | 'desc'
  ) =>
    prisma.appointment.findMany({
      where: { businessId, clientId: { in: ids }, ...when },
      orderBy: { startTime: order },
      distinct: ['clientId'],
      select: {
        clientId: true,
        startTime: true,
        staff: { select: { displayName: true } },
      },
    });
  const [last, next] = ids.length
    ? await Promise.all([
        visitsOf(happened(now), 'desc'),
        visitsOf(upcoming(now), 'asc'),
      ])
    : [[], []];
  const byClient = (rows: typeof last) =>
    new Map(
      rows.map(row => [
        row.clientId,
        {
          at: row.startTime.toISOString(),
          stylist: clean(row.staff.displayName),
        },
      ])
    );
  const lastOf = byClient(last);
  const nextOf = byClient(next);

  return {
    total,
    clients: clients.map(client => ({
      id: client.id,
      firstName: clean(client.firstName),
      lastName: clean(client.lastName),
      phone: client.phone,
      email: client.email,
      visits: client._count.appointments,
      lastVisit: lastOf.get(client.id) ?? null,
      nextVisit: nextOf.get(client.id) ?? null,
    })),
  };
}

/** A visit on a client's card. */
export interface ClientCardVisit extends ClientVisit {
  id: string;
  services: string[];
  status: AppointmentStatus;
  /**
   * The visit's price in the salon's currency; null for someone who doesn't
   * see takings (`canSeeTakings`).
   */
  price: number | null;
  /** Who it was booked for, when that isn't this client's name (#273). */
  bookedFor: string | null;
  /** Allergies and health as told for this visit (#283); see `ClientCard`. */
  health: string | null;
}

export interface ClientCard {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  notes: string | null;
  /** Allergies and health; null too for someone who isn't shown them (#283). */
  health: string | null;
  /** Whether this viewer is shown them, and so may change them. */
  seesHealth: boolean;
  emailMarketing: boolean;
  smsMarketing: boolean;
  /** When they agreed to offers by email, as ISO, and where (#281). */
  emailConsent: { at: string; from: ConsentSource } | null;
  /** False once they have stopped reminders themselves (#282). */
  emailReminders: boolean;
  /** When they were added or first came in, whichever is earlier, as ISO. */
  since: string;
  visits: number;
  /** Booked and still to come, soonest first. */
  upcoming: ClientCardVisit[];
  /** Everything before now, newest first, at most `CARD_HISTORY`. */
  history: ClientCardVisit[];
}

const CARD_HISTORY = 20;

const cardVisit = {
  id: true,
  startTime: true,
  status: true,
  totalPrice: true,
  clientName: true,
  health: true,
  client: { select: { firstName: true, lastName: true } },
  staff: { select: { displayName: true } },
  services: {
    orderBy: { serviceOrder: 'asc' },
    // The name as booked, not as the menu says it now.
    select: { serviceName: true },
  },
} satisfies Prisma.AppointmentSelect;

type CardVisitRow = Prisma.AppointmentGetPayload<{ select: typeof cardVisit }>;

const toCardVisit = (row: CardVisitRow): ClientCardVisit => ({
  bookedFor: nameOnFile(row) && clean(visitName(row).full),
  health: row.health,
  id: row.id,
  at: row.startTime.toISOString(),
  stylist: clean(row.staff.displayName),
  services: row.services.map(each => clean(each.serviceName)),
  status: row.status,
  price: Number(row.totalPrice),
});

/** The same card with no prices, for someone who doesn't see takings. */
function withoutPrices(card: ClientCard): ClientCard {
  const strip = (visit: ClientCardVisit) => ({ ...visit, price: null });
  return {
    ...card,
    upcoming: card.upcoming.map(strip),
    history: card.history.map(strip),
  };
}

/** The same card without a word on their health (#283). */
function withoutHealth(card: ClientCard): ClientCard {
  const strip = (visit: ClientCardVisit) => ({ ...visit, health: null });
  return {
    ...card,
    health: null,
    seesHealth: false,
    upcoming: card.upcoming.map(strip),
    history: card.history.map(strip),
  };
}

/** One client, with their visits; null when they aren't this salon's. */
async function clientCard(
  businessId: string,
  clientId: string,
  now: Date = new Date()
): Promise<ClientCard | null> {
  const client = await prisma.client.findFirst({
    where: { id: clientId, businessId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      email: true,
      notes: true,
      health: true,
      emailMarketing: true,
      smsMarketing: true,
      emailConsentAt: true,
      emailConsentFrom: true,
      emailReminders: true,
      createdAt: true,
      _count: {
        select: { appointments: { where: { businessId, ...happened(now) } } },
      },
    },
  });
  if (!client) return null;

  const [first, upcomingRows, historyRows] = await Promise.all([
    // Clients brought over from another system can predate their record.
    prisma.appointment.findFirst({
      where: { businessId, clientId },
      orderBy: { startTime: 'asc' },
      select: { startTime: true },
    }),
    prisma.appointment.findMany({
      where: { businessId, clientId, ...upcoming(now) },
      orderBy: { startTime: 'asc' },
      select: cardVisit,
      take: 10,
    }),
    prisma.appointment.findMany({
      where: { businessId, clientId, startTime: { lt: now } },
      orderBy: { startTime: 'desc' },
      select: cardVisit,
      take: CARD_HISTORY,
    }),
  ]);

  return {
    id: client.id,
    firstName: clean(client.firstName),
    lastName: clean(client.lastName),
    phone: client.phone,
    email: client.email,
    notes: client.notes,
    health: client.health,
    seesHealth: true,
    emailMarketing: client.emailMarketing,
    smsMarketing: client.smsMarketing,
    emailConsent:
      client.emailConsentAt && client.emailConsentFrom
        ? {
            at: client.emailConsentAt.toISOString(),
            from: client.emailConsentFrom,
          }
        : null,
    emailReminders: client.emailReminders,
    since: (first && first.startTime < client.createdAt
      ? first.startTime
      : client.createdAt
    ).toISOString(),
    visits: client._count.appointments,
    upcoming: upcomingRows.map(toCardVisit),
    history: historyRows.map(toCardVisit),
  };
}

interface CardViewer {
  userId: string;
  role: BusinessRole;
}

/** Whether a client's health is this viewer's to know (#283). */
export async function seesHealthOf(
  businessId: string,
  clientId: string,
  { userId, role }: CardViewer
): Promise<boolean> {
  if (seesHealth(role, false)) return true;
  const looksAfter = await prisma.appointment.count({
    where: {
      businessId,
      clientId,
      status: { not: 'CANCELLED' },
      OR: [{ staff: { userId } }, { parts: { some: { staff: { userId } } } }],
    },
  });
  return seesHealth(role, looksAfter > 0);
}

/**
 * A client's card as this viewer may see it: prices only for those who see
 * takings, allergies only for those who look after them, and a shared
 * front-desk device gets the private card (#163).
 */
export async function clientCardFor(
  businessId: string,
  clientId: string,
  viewer: CardViewer & { shared: boolean }
): Promise<ClientCard | null> {
  const [found, salon, healthToo] = await Promise.all([
    clientCard(businessId, clientId),
    prisma.business.findUnique({
      where: { id: businessId },
      select: { showTakingsToStaff: true },
    }),
    seesHealthOf(businessId, clientId, viewer),
  ]);
  if (!found) return null;
  if (viewer.shared) return privateCard(found);
  const card = healthToo ? found : withoutHealth(found);
  return canSeeTakings(viewer.role, salon?.showTakingsToStaff ?? false)
    ? card
    : withoutPrices(card);
}
