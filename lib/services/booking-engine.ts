import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import {
  type BookingRules,
  earliestStart,
  onlineNoticeHours,
} from '@/lib/booking/booking-rules';
import { formatMoney } from '@/lib/booking/booking-format';
import type { SalonPolicies } from '@/lib/booking/salon-policies';
import type { TimeSlot } from '@/types/booking';
import { startTimes } from '@/lib/calendar/working-hours';
import { dateKeyIn, minutesIntoBusinessDay } from './business-time';
import { ClientService } from './client-service';
import { timesNear } from './open-times';
import { claimSlot, hasOverlappingAppointment } from './staff-schedule-lock';
import { workingDay } from './working-day';
import { visitName } from './visit-name';

/**
 * The one way an appointment is booked (#159).
 *
 * `/book` and the front desk's booking sheet both write through `bookVisit`,
 * so there is one set of checks and one write under the staff member's lock.
 * What differs between them is the rules, and only these:
 *
 * |                                  | online | desk | desk-any-time |
 * | -------------------------------- | ------ | ---- | ------------- |
 * | salon takes online bookings      | needed | —    | —             |
 * | service is bookable online       | needed | —    | —             |
 * | stylist takes online bookings    | needed | —    | —             |
 * | salon's minimum notice           | needed | —    | —             |
 * | inside the stylist's hours       | needed | needed | —           |
 * | not already started              | needed | the current 15 minutes may have | same |
 * | not double-booked (the lock)     | needed | needed, unless `over` | same |
 *
 * Who may use `desk-any-time` is the caller's decision (owners and managers;
 * see `canBookAnyTime`), and so is who may book `over`; nothing here trusts a client to say so.
 */
export type { BookingRules };
export { canBookAnyTime, earliestStart } from '@/lib/booking/booking-rules';

export enum BookingErrorType {
  BUSINESS_NOT_FOUND = 'BUSINESS_NOT_FOUND',
  BUSINESS_INACTIVE = 'BUSINESS_INACTIVE',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  SLOT_UNAVAILABLE = 'SLOT_UNAVAILABLE',
  BOOKING_CONFLICT = 'BOOKING_CONFLICT',
  SERVICES_UNAVAILABLE = 'SERVICES_UNAVAILABLE',
  STAFF_UNAVAILABLE = 'STAFF_UNAVAILABLE',
  PRICE_CHANGED = 'PRICE_CHANGED',
  CLIENT_NOT_FOUND = 'CLIENT_NOT_FOUND',
  SUSPICIOUS_ACTIVITY = 'SUSPICIOUS_ACTIVITY',
  SYSTEM_ERROR = 'SYSTEM_ERROR',
}

export class BookingError extends Error {
  constructor(
    readonly type: BookingErrorType,
    message: string,
    readonly userMessage: string,
    readonly alternativeSlots?: TimeSlot[],
    /** For PRICE_CHANGED: what the visit costs now. */
    readonly price?: number
  ) {
    super(message);
    this.name = 'BookingError';
  }
}

/** Someone new, as the person booking typed them. */
export interface NewClient {
  firstName: string;
  lastName: string;
  /**
   * Both required online. The desk may have neither (#272): someone who
   * walked in and gave a name, with no client record to find or make.
   */
  email?: string;
  phone?: string;
  notes?: string;
  marketingOptIn?: boolean;
}

export interface VisitRequest {
  businessId: string;
  rules: BookingRules;
  serviceIds: string[];
  staffId: string;
  startTime: Date;
  /** `sameAs`: rebooking, for whoever that visit was for (#273). */
  client: NewClient | { clientId: string } | { sameAs: string };
  /** What the person booking was told it costs; checked when given (#222). */
  price?: number;
  /** Over someone already booked then (#274): at the desk only. */
  over?: boolean;
  /** The visit's notes, shown to the client. */
  notes?: string;
  /**
   * Allergies and health (#283): for the stylist, and in no email. Kept on
   * the visit, and on the client's card when this booking makes one.
   */
  health?: string;
  /** For tests: the moment the booking is made. */
  now?: Date;
}

export interface BookedService {
  id: string;
  name: string;
  duration: number;
  price: number;
}

export interface BookedVisit {
  appointment: {
    id: string;
    startTime: Date;
    endTime: Date;
    confirmationNumber: string;
  };
  business: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    currency: string;
    email?: string;
    phone?: string;
    address?: string;
    policies: SalonPolicies;
    /** Until when its client can change it online, if they can. */
    changeNoticeHours: number | null;
  };
  services: BookedService[];
  staff: { id: string; displayName: string; title?: string };
  /** As typed for a new client; from the record for an existing one. */
  client: {
    /** Null for a walk-in with no way to reach them, so no record. */
    id: string | null;
    isNew: boolean;
    firstName: string;
    lastName: string;
    email?: string;
    phone?: string;
  };
  totalDuration: number;
  totalPrice: number;
}

const MINUTE = 60 * 1000;

const cents = (amount: number) => Math.round(amount * 100);

const isOnline = (rules: BookingRules) => rules === 'online';

async function loadBusiness(businessId: string, rules: BookingRules) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: {
      id: true,
      name: true,
      slug: true,
      email: true,
      phone: true,
      address: true,
      timezone: true,
      currency: true,
      cancellationPolicy: true,
      noShowPolicy: true,
      preparationInstructions: true,
      bookingEnabled: true,
      onlineBooking: true,
      publicBookingConfig: {
        select: { minimumNoticeHours: true, changeNoticeHours: true },
      },
    },
  });

  if (!business) {
    throw new BookingError(
      BookingErrorType.BUSINESS_NOT_FOUND,
      'Business not found',
      'This booking link doesn’t lead to a salon. Check it, or ask the salon for a new one.'
    );
  }
  if (
    isOnline(rules) &&
    (!business.bookingEnabled || !business.onlineBooking)
  ) {
    throw new BookingError(
      BookingErrorType.BUSINESS_INACTIVE,
      'Booking disabled for business',
      'This salon isn’t taking online bookings right now. Call them to book.'
    );
  }
  return business;
}

/**
 * The services as this stylist does them, and what the visit costs. A
 * stylist's own price for a service wins over the menu's.
 */
async function priceVisit(
  businessId: string,
  rules: BookingRules,
  serviceIds: string[],
  staffId: string
) {
  const online = isOnline(rules);
  const services = await prisma.service.findMany({
    where: {
      id: { in: serviceIds },
      businessId,
      isActive: true,
      ...(online && { isOnline: true }),
    },
    include: {
      staff: {
        where: {
          staffId,
          staff: {
            businessId,
            isActive: true,
            ...(online && { acceptsOnlineBookings: true }),
          },
        },
        include: {
          staff: { select: { id: true, displayName: true, title: true } },
        },
      },
    },
  });

  if (services.length !== new Set(serviceIds).size) {
    throw new BookingError(
      BookingErrorType.SERVICES_UNAVAILABLE,
      'Some services are not available',
      online
        ? 'One of those services can’t be booked online any more. Choose your services again.'
        : 'One of those services isn’t offered any more. Choose the services again.'
    );
  }

  const staff = services[0].staff[0]?.staff;
  if (!staff || !services.every(service => service.staff.length > 0)) {
    throw new BookingError(
      BookingErrorType.STAFF_UNAVAILABLE,
      'Staff member cannot perform all selected services',
      'That stylist doesn’t do all of those services. Choose someone else, or different services.'
    );
  }

  // In the order asked for: it is the order they happen in.
  const ordered = serviceIds.map(id =>
    services.find(service => service.id === id)!
  );
  const booked: BookedService[] = ordered.map(service => ({
    id: service.id,
    name: service.name,
    duration: service.duration,
    price: Number(service.staff[0].customPrice ?? service.price),
  }));

  return {
    services: booked,
    staff,
    duration: booked.reduce((sum, service) => sum + service.duration, 0),
    price: booked.reduce((sum, service) => sum + service.price, 0),
  };
}

/**
 * Whether `start` is one of the times this stylist's day has for a visit of
 * `duration` minutes, taken or not. Without it a request could book any
 * minute of the night.
 */
async function inHours(
  businessId: string,
  staffId: string,
  start: Date,
  duration: number,
  timezone: string
): Promise<boolean> {
  const { stylists } = await workingDay(
    businessId,
    dateKeyIn(start, timezone),
    [staffId]
  );
  return startTimes(stylists.get(staffId) ?? [], duration).includes(
    minutesIntoBusinessDay(start, timezone)
  );
}

async function slotTakenError({
  businessId,
  staffId,
  startTime,
  serviceIds,
  rules,
}: VisitRequest): Promise<BookingError> {
  let alternativeSlots: TimeSlot[] = [];
  try {
    alternativeSlots = await timesNear({
      businessId,
      serviceIds,
      staffId,
      rules: isOnline(rules) ? 'online' : 'desk',
      startTime,
    });
  } catch (error) {
    console.error('No other times to offer:', error);
  }

  return new BookingError(
    BookingErrorType.BOOKING_CONFLICT,
    'Time slot is no longer available',
    'Someone else just booked that time. Choose another one.',
    alternativeSlots
  );
}

function checkTiming(
  rules: BookingRules,
  start: Date,
  now: Date,
  noticeHours: number
) {
  if (start.getTime() < earliestStart('desk', now, 0).getTime()) {
    throw new BookingError(
      BookingErrorType.SLOT_UNAVAILABLE,
      'Cannot book appointments in the past',
      'That time has passed. Choose a later one.'
    );
  }
  if (
    isOnline(rules) &&
    start.getTime() < earliestStart(rules, now, noticeHours).getTime()
  ) {
    throw new BookingError(
      BookingErrorType.SLOT_UNAVAILABLE,
      'Insufficient notice for booking',
      `Online bookings need at least ${noticeHours} hour${noticeHours === 1 ? '' : 's'} of notice. Choose a later time, or call the salon.`
    );
  }
}

async function resolveClient(
  businessId: string,
  client: VisitRequest['client'],
  health: string | null
): Promise<BookedVisit['client']> {
  if ('clientId' in client) {
    const record = await prisma.client.findFirst({
      where: { id: client.clientId, businessId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
      },
    });
    if (!record) {
      throw new BookingError(
        BookingErrorType.CLIENT_NOT_FOUND,
        'Client not found in this business',
        'That client couldn’t be found. Search again or add them as new.'
      );
    }
    return {
      id: record.id,
      isNew: false,
      firstName: record.firstName,
      lastName: record.lastName,
      email: record.email ?? undefined,
      phone: record.phone ?? undefined,
    };
  }

  if ('sameAs' in client) {
    const visit = await prisma.appointment.findFirst({
      where: { id: client.sameAs, businessId },
      select: {
        clientId: true,
        clientName: true,
        clientEmail: true,
        clientPhone: true,
        client: {
          select: { firstName: true, lastName: true, email: true, phone: true },
        },
      },
    });
    if (!visit) {
      throw new BookingError(
        BookingErrorType.CLIENT_NOT_FOUND,
        'Visit to rebook not found in this business',
        'That visit couldn’t be found. Search for the client instead.'
      );
    }
    const { firstName, lastName } = visitName(visit);
    return {
      id: visit.clientId,
      isNew: false,
      firstName,
      lastName,
      email: visit.clientEmail ?? visit.client?.email ?? undefined,
      phone: visit.clientPhone ?? visit.client?.phone ?? undefined,
    };
  }

  // A booking attaches to an existing client but never edits their record;
  // everything said back to the person booking uses what they typed.
  const typed = {
    firstName: InputSanitizer.sanitizeString(client.firstName).trim(),
    lastName: InputSanitizer.sanitizeString(client.lastName).trim(),
    email: client.email?.toLowerCase().trim() || undefined,
    phone: client.phone?.trim() || undefined,
  };
  // Nothing to find them by again: the visit keeps the name, and the client
  // book is spared a second Ana every time one walks in (#272).
  if (!typed.email && !typed.phone) {
    return { id: null, isNew: false, ...typed };
  }
  const { client: record, created } =
    await ClientService.findOrCreateForBooking({
      businessId,
      ...typed,
      notes: client.notes,
      health,
      marketingOptIn: client.marketingOptIn ?? false,
    });
  return { id: record.id, isNew: created, ...typed };
}

function confirmationNumber(): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `${timestamp}${random}`.toUpperCase();
}

/**
 * Book a visit under the given rules. Throws a `BookingError` the caller can
 * show as it is; anything else is a fault.
 */
export async function bookVisit(request: VisitRequest): Promise<BookedVisit> {
  const { businessId, rules, serviceIds, staffId, startTime } = request;
  const now = request.now ?? new Date();

  const business = await loadBusiness(businessId, rules);
  const visit = await priceVisit(businessId, rules, serviceIds, staffId);

  if (
    request.price !== undefined &&
    cents(request.price) !== cents(visit.price)
  ) {
    throw new BookingError(
      BookingErrorType.PRICE_CHANGED,
      'The price is not what the client was shown',
      `The price is now ${formatMoney(visit.price, business.currency)}. Book again if that works for you.`,
      undefined,
      visit.price
    );
  }

  // The end is the services' length from the start, never what was sent.
  const endTime = new Date(startTime.getTime() + visit.duration * MINUTE);

  checkTiming(
    rules,
    startTime,
    now,
    onlineNoticeHours(business.publicBookingConfig)
  );

  if (
    rules !== 'desk-any-time' &&
    !(await inHours(
      businessId,
      staffId,
      startTime,
      visit.duration,
      business.timezone
    ))
  ) {
    throw new BookingError(
      BookingErrorType.SLOT_UNAVAILABLE,
      'Outside the stylist’s hours',
      `${visit.staff.displayName} isn’t working then. Choose one of the times shown.`
    );
  }

  const parts = [{ staffId, startTime, endTime }];
  const over = request.over === true && !isOnline(rules);

  // The fast path: a slot that is plainly taken fails before a client record
  // is written. It cannot be the guarantee — that is the lock below.
  if (
    !over &&
    (await hasOverlappingAppointment(prisma, { businessId, parts }))
  ) {
    throw await slotTakenError(request);
  }

  // Every character of it counts: "PPD > 0.5%" isn't "PPD 0.5%". It is only
  // ever shown as text.
  const health = request.health?.trim() || null;
  const client = await resolveClient(businessId, request.client, health);
  const notes = request.notes
    ? InputSanitizer.sanitizeNotes(request.notes)
    : undefined;
  const number = confirmationNumber();

  // The clash check and the insert share a transaction and the staff
  // member's lock, so of several concurrent requests for one slot exactly
  // one is booked and the rest see the slot taken.
  const created = await prisma.$transaction(async tx => {
    if (!(await claimSlot(tx, { businessId, parts, over }))) {
      return null;
    }
    const appointment = await tx.appointment.create({
      data: {
        businessId,
        clientId: client.id,
        staffId,
        startTime,
        endTime,
        status: 'SCHEDULED',
        totalDuration: visit.duration,
        totalPrice: visit.price,
        notes,
        health,
        // As typed, beside the client record a booking never edits, so
        // staff can see when someone booked under an existing client's
        // email or phone with different details.
        clientName: `${client.firstName} ${client.lastName}`.trim(),
        clientEmail: client.email,
        clientPhone: client.phone,
        internalNotes: `Confirmation: ${number}`,
        parts: { create: parts },
      },
      select: { id: true, startTime: true, endTime: true },
    });

    let offset = 0;
    for (const [index, service] of visit.services.entries()) {
      await tx.appointmentService.create({
        data: {
          appointmentId: appointment.id,
          serviceId: service.id,
          serviceName: service.name,
          assignedStaffId: staffId,
          price: service.price,
          duration: service.duration,
          serviceOrder: index + 1,
          startOffset: offset,
        },
      });
      offset += service.duration;
    }
    return appointment;
  });

  // Alternatives are searched after the transaction, not holding the lock.
  if (!created) {
    throw await slotTakenError(request);
  }

  return {
    appointment: { ...created, confirmationNumber: number },
    business: {
      id: business.id,
      name: business.name,
      slug: business.slug,
      timezone: business.timezone,
      currency: business.currency,
      email: business.email ?? undefined,
      phone: business.phone ?? undefined,
      address: business.address ?? undefined,
      policies: {
        cancellationPolicy: business.cancellationPolicy,
        noShowPolicy: business.noShowPolicy,
        preparationInstructions: business.preparationInstructions,
      },
      changeNoticeHours:
        business.publicBookingConfig?.changeNoticeHours ?? null,
    },
    services: visit.services,
    staff: {
      id: visit.staff.id,
      displayName: visit.staff.displayName,
      title: visit.staff.title ?? undefined,
    },
    client,
    totalDuration: visit.duration,
    totalPrice: visit.price,
  };
}
