import { changeableUntil } from '@/lib/booking/booking-rules';
import { bookingDays, salonToday } from '@/lib/booking/booking-days';
import { appointmentWhen } from '@/lib/email/appointment-time';
import { emailService } from '@/lib/email/email-service';
import { salonRecipientsForBooking } from '@/lib/email/salon-recipients';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import {
  dateKeyIn,
  minutesIntoBusinessDay,
} from '@/lib/services/business-time';
import { clockTime } from '@/lib/calendar/working-hours';
import { timesToMove } from './open-times';
import { countAsReminded } from './reminders';
import { VisitError, cancelVisit, moveVisit } from './visit-actions';
import {
  VISIT_TO_EMAIL,
  type VisitToEmail,
  clientEmail,
  salonAlert,
} from './visit-email';
import { visitName } from './visit-name';
import { VISIT_PARTS, holdsSlot } from './visit-parts';

/**
 * What a client does with their own visit, from the link in their email
 * (#84). Holding the link is the whole of their permission, so every function
 * takes the visit id the link was checked for (`lib/booking/visit-link.ts`)
 * and touches nothing else.
 */

const CLIENT_VISIT = {
  id: true,
  businessId: true,
  staffId: true,
  startTime: true,
  endTime: true,
  status: true,
  checkedInAt: true,
  totalPrice: true,
  parts: VISIT_PARTS,
  staff: { select: { displayName: true } },
  services: {
    select: { id: true, serviceName: true, price: true },
    orderBy: { serviceOrder: 'asc' },
  },
  business: {
    select: {
      isActive: true,
      timezone: true,
      bookingEnabled: true,
      onlineBooking: true,
      publicBookingConfig: {
        select: {
          isEnabled: true,
          advanceBookingDays: true,
          changeNoticeHours: true,
        },
      },
    },
  },
} satisfies Prisma.AppointmentSelect;

type Row = Prisma.AppointmentGetPayload<{ select: typeof CLIENT_VISIT }>;

/** What can still happen to it, from the client's side. */
type ClientStanding =
  /** Theirs to change until `until`; the salon may only take cancellations. */
  | { kind: 'open'; canMove: boolean; until: Date }
  /** Too close to the visit, or a salon that wants to be asked. */
  | { kind: 'ask'; late: boolean }
  | { kind: 'cancelled' }
  /** Under way, finished or missed. */
  | { kind: 'over' };

export interface ClientVisit {
  id: string;
  businessId: string;
  staffId: string;
  staffName: string;
  /** The day it is on, `YYYY-MM-DD` on the salon's calendar. */
  date: string;
  start: Date;
  end: Date;
  services: { id: string; name: string; price: number }[];
  totalPrice: number;
  standing: ClientStanding;
  /** The days it could move to, `YYYY-MM-DD` on the salon's calendar. */
  days: string[];
}

function standingOf(visit: Row, now: Date): ClientStanding {
  if (visit.status === 'CANCELLED') return { kind: 'cancelled' };
  if (
    !holdsSlot(visit.status) ||
    visit.status === 'IN_PROGRESS' ||
    visit.checkedInAt ||
    visit.startTime <= now
  ) {
    return { kind: 'over' };
  }
  const { bookingEnabled, onlineBooking, publicBookingConfig } = visit.business;
  const until = changeableUntil(visit.startTime, publicBookingConfig);
  if (!until || until <= now) return { kind: 'ask', late: until !== null };
  return {
    kind: 'open',
    until,
    canMove: Boolean(
      bookingEnabled && onlineBooking && publicBookingConfig?.isEnabled
    ),
  };
}

async function find(appointmentId: string): Promise<Row | null> {
  const visit = await prisma.appointment.findUnique({
    where: { id: appointmentId },
    select: CLIENT_VISIT,
  });
  return visit?.business.isActive ? visit : null;
}

/** As far ahead as the booking page looks (`app/book/[businessId]`). */
const MAX_DAYS = 60;

function daysAhead({ business }: Row, now: Date): string[] {
  const ahead = business.publicBookingConfig?.advanceBookingDays ?? 30;
  return bookingDays(
    salonToday(business.timezone, now),
    Math.min(ahead + 1, MAX_DAYS)
  ).map(({ date }) => date);
}

/** The visit for its own page, or null when it is gone. */
export async function clientVisit(
  appointmentId: string,
  now: Date = new Date()
): Promise<ClientVisit | null> {
  const visit = await find(appointmentId);
  if (!visit) return null;
  return {
    id: visit.id,
    businessId: visit.businessId,
    staffId: visit.staffId,
    staffName: visit.staff.displayName,
    date: dateKeyIn(visit.startTime, visit.business.timezone),
    start: visit.startTime,
    end: visit.endTime,
    services: visit.services.map(({ id, serviceName, price }) => ({
      id,
      name: serviceName,
      price: Number(price),
    })),
    totalPrice: Number(visit.totalPrice),
    standing: standingOf(visit, now),
    days: daysAhead(visit, now),
  };
}

/** The visit, if its client may still do this to it. */
async function changeable(
  appointmentId: string,
  change: 'move' | 'cancel',
  now: Date
): Promise<Row> {
  const visit = await find(appointmentId);
  if (!visit) {
    throw new VisitError('NOT_FOUND', 'This appointment isn’t here any more.');
  }
  const standing = standingOf(visit, now);
  if (standing.kind === 'cancelled') {
    throw new VisitError('FINISHED', 'This appointment is already cancelled.');
  }
  if (standing.kind === 'over') {
    throw new VisitError(
      'FINISHED',
      'This appointment has started, so it can’t change any more.'
    );
  }
  if (standing.kind === 'ask' || (change === 'move' && !standing.canMove)) {
    throw new VisitError(
      'NOT_ALLOWED',
      'This can’t be changed online any more. Get in touch with the salon.'
    );
  }
  return visit;
}

const LOOK_AHEAD = 14;

/** The times on one day, and the next day that has some when it has none. */
export async function timesForClient(
  appointmentId: string,
  date: string,
  now: Date = new Date()
) {
  const visit = await changeable(appointmentId, 'move', now);
  const days = daysAhead(visit, now);
  const from = days.indexOf(date);
  if (from < 0) return { times: [], nextDate: null };
  const times = await timesToMove(visit, date, now);
  if (times.length > 0) return { times, nextDate: null };
  for (const later of days.slice(from + 1, from + 1 + LOOK_AHEAD)) {
    if ((await timesToMove(visit, later, now)).length > 0) {
      return { times, nextDate: later };
    }
  }
  return { times, nextDate: null };
}

/** What a status change made here is signed with, in the visit's history. */
const BY_CLIENT = 'client';

export async function moveForClient(
  appointmentId: string,
  startTime: Date,
  now: Date = new Date()
): Promise<{ emailed: boolean }> {
  const visit = await changeable(appointmentId, 'move', now);
  const { timezone } = visit.business;
  const date = dateKeyIn(startTime, timezone);
  // Only a time that is on offer: `moveVisit` holds staff to less.
  const offered =
    daysAhead(visit, now).includes(date) &&
    (await timesToMove(visit, date, now)).some(
      time => time.startTime.getTime() === startTime.getTime()
    );
  if (!offered) {
    throw new VisitError(
      'SLOT_TAKEN',
      'That time isn’t free any more. Choose another one.'
    );
  }
  await moveVisit({
    businessId: visit.businessId,
    appointmentId: visit.id,
    staffId: visit.staffId,
    date,
    time: clockTime(minutesIntoBusinessDay(startTime, timezone)),
    anyTime: false,
    now,
  });
  return announce(visit, 'moved', now);
}

export async function cancelForClient(
  appointmentId: string,
  now: Date = new Date()
): Promise<{ emailed: boolean }> {
  const visit = await changeable(appointmentId, 'cancel', now);
  await cancelVisit(
    visit.businessId,
    visit.id,
    BY_CLIENT,
    'Cancelled online by the client'
  );
  return announce(visit, 'cancelled', now);
}

/**
 * Tell the client it worked, and the salon what happened: the stylist in the
 * app, the stylist and the owners by email. The change is already made, so
 * nothing that fails here may say it wasn't.
 */
async function announce(
  before: Row,
  news: 'moved' | 'cancelled',
  now: Date
): Promise<{ emailed: boolean }> {
  let visit: VisitToEmail;
  try {
    visit = await prisma.appointment.findUniqueOrThrow({
      where: { id: before.id },
      select: VISIT_TO_EMAIL,
    });
  } catch (error) {
    console.error('Nobody was told about a client’s change:', error);
    return { emailed: false };
  }
  const previous =
    news === 'moved'
      ? appointmentWhen(before, visit.business.timezone)
      : undefined;

  const tellClient = async () => {
    const email = clientEmail(visit, now);
    if (!email) return false;
    const { success } = previous
      ? await emailService.sendAppointmentMoved(email, previous)
      : await emailService.sendAppointmentCancelled(email);
    if (success && previous) await countAsReminded(visit, now);
    return success;
  };

  // Whatever the desk had still to tell them, this has said instead.
  const forgetNotice = async () => {
    await prisma.clientNotice.deleteMany({
      where: { appointmentId: visit.id },
    });
  };

  const tellStylist = async () => {
    const { full } = visitName(visit);
    const { appointmentDate, appointmentTime } = appointmentWhen(
      visit,
      visit.business.timezone
    );
    await prisma.staffNotification.create({
      data: {
        businessId: visit.businessId,
        staffId: visit.staffId,
        type: news === 'moved' ? 'BOOKING_MODIFIED' : 'BOOKING_CANCELLED',
        title: news === 'moved' ? 'Visit moved' : 'Visit cancelled',
        message:
          news === 'moved'
            ? `${full} moved their visit to ${appointmentDate} at ${appointmentTime}.`
            : `${full} cancelled their visit on ${appointmentDate} at ${appointmentTime}.`,
        metadata: {
          appointmentId: visit.id,
          clientName: full,
          services: visit.services.map(service => service.serviceName),
          dateTime: visit.startTime.toISOString(),
        },
      },
    });
  };

  const tellSalon = async () => {
    const recipients = await salonRecipientsForBooking(
      visit.businessId,
      visit.staffId
    );
    await emailService.sendSalonAlert(
      recipients,
      { ...salonAlert(visit), previous },
      news
    );
  };

  const [client, ...salon] = await Promise.allSettled([
    tellClient(),
    forgetNotice(),
    tellStylist(),
    tellSalon(),
  ]);
  for (const result of [client, ...salon]) {
    if (result.status === 'rejected') {
      console.error('A client’s change wasn’t announced:', result.reason);
    }
  }
  return { emailed: client.status === 'fulfilled' && client.value };
}
