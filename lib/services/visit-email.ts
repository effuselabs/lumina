import { emailChoicesPath } from '@/lib/booking/email-choices-link';
import { manageVisit } from '@/lib/booking/visit-link';
import { appUrl } from '@/lib/app-url';
import { appointmentWhen } from '@/lib/email/appointment-time';
import type { BookingEmailData } from '@/lib/email/email-service';
import { dateKeyIn } from '@/lib/services/business-time';
import type { Prisma } from '@prisma/client';
import { visitName } from './visit-name';

/** What an email about a visit needs, to its client or to the salon. */
export const VISIT_TO_EMAIL = {
  id: true,
  businessId: true,
  staffId: true,
  startTime: true,
  endTime: true,
  totalPrice: true,
  clientName: true,
  clientEmail: true,
  clientPhone: true,
  notes: true,
  client: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
    },
  },
  staff: { select: { displayName: true } },
  services: {
    select: { serviceName: true },
    orderBy: { serviceOrder: 'asc' },
  },
  business: {
    select: {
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
      publicBookingConfig: { select: { changeNoticeHours: true } },
    },
  },
} satisfies Prisma.AppointmentSelect;

export type VisitToEmail = Prisma.AppointmentGetPayload<{
  select: typeof VISIT_TO_EMAIL;
}>;

const minutes = ({ startTime, endTime }: VisitToEmail) =>
  (endTime.getTime() - startTime.getTime()) / 60_000;

const servicesOf = (visit: VisitToEmail) =>
  visit.services.map(service => service.serviceName).join(', ');

/**
 * Where a visit's emails go: the address given when it was booked, which can
 * differ from the one on the client's card, then the card's.
 */
const emailOf = ({ clientEmail, client }: VisitToEmail) =>
  clientEmail ?? client?.email ?? undefined;

/** The email to its client, or null when there is no address to send it to. */
export function clientEmail(
  visit: VisitToEmail,
  now?: Date
): BookingEmailData | null {
  const to = emailOf(visit);
  if (!to) return null;
  const { business } = visit;
  return {
    businessId: visit.businessId,
    customerName: visitName(visit).full,
    customerEmail: to,
    businessName: business.name,
    serviceName: servicesOf(visit),
    staffName: visit.staff.displayName,
    ...appointmentWhen(visit, business.timezone),
    duration: minutes(visit),
    price: Number(visit.totalPrice),
    currency: business.currency,
    policies: business,
    businessAddress: business.address ?? undefined,
    businessPhone: business.phone ?? undefined,
    businessEmail: business.email ?? undefined,
    appointmentId: visit.id,
    notes: visit.notes ?? undefined,
    choices: visit.client
      ? appUrl(emailChoicesPath(visit.client.id))
      : undefined,
    manage: manageVisit(
      visit,
      {
        timezone: business.timezone,
        changeNoticeHours:
          business.publicBookingConfig?.changeNoticeHours ?? null,
      },
      now
    ),
  };
}

/** The same visit, as the salon is told about it. */
export function salonAlert(visit: VisitToEmail) {
  const { business } = visit;
  const day = dateKeyIn(visit.startTime, business.timezone);
  return {
    businessId: visit.businessId,
    businessName: business.name,
    appointmentId: visit.id,
    clientName: visitName(visit).full,
    clientEmail: emailOf(visit),
    clientPhone: visit.clientPhone ?? visit.client?.phone ?? undefined,
    serviceName: servicesOf(visit),
    staffName: visit.staff.displayName,
    ...appointmentWhen(visit, business.timezone),
    price: Number(visit.totalPrice),
    currency: business.currency,
    notes: visit.notes ?? undefined,
    viewLink: appUrl(
      `/dashboard/${business.slug}/appointments/calendar?date=${day}`
    ),
  };
}
