import { salonToday } from '@/lib/booking/booking-days';
import { earliestStart } from '@/lib/booking/booking-rules';
import {
  clockMinutes,
  withinWindows,
  workingWindows,
} from '@/lib/calendar/working-hours';
import { prisma } from '@/lib/prisma';
import type { AppointmentStatus, Prisma } from '@prisma/client';
import { AvailabilityCacheInvalidation } from './availability-cache-invalidation';
import {
  businessDayBounds,
  businessTimeToInstant,
  dayOfWeekFor,
} from './business-time';
import { claimSlot } from './staff-schedule-lock';
import {
  VISIT_PARTS,
  type VisitPart,
  holdsSlot,
  moveParts,
  replaceParts,
} from './visit-parts';

/**
 * What staff do to a booked visit from the calendar (#160): check the client
 * in, move it, cancel it, say how it ended (#266), and undo each. Every function takes a business id
 * the route has already proved the caller belongs to, and finds the
 * appointment inside that business only.
 *
 * A move puts the appointment into a slot, so like every such path it goes
 * through `claimSlot` under the stylist's lock: of two moves into one gap,
 * one lands and the other is told the time is taken.
 */

export type VisitErrorType =
  | 'NOT_FOUND'
  | 'FINISHED'
  | 'OUTSIDE_HOURS'
  | 'IN_THE_PAST'
  | 'CANNOT_DO_SERVICE'
  | 'SLOT_TAKEN'
  /** Someone else changed it first. */
  | 'CHANGED'
  | 'NOT_YET'
  | 'NOT_ALLOWED';

export class VisitError extends Error {
  constructor(
    readonly type: VisitErrorType,
    readonly userMessage: string
  ) {
    super(userMessage);
    this.name = 'VisitError';
  }

  get status(): number {
    switch (this.type) {
      case 'NOT_FOUND':
        return 404;
      case 'SLOT_TAKEN':
      case 'CHANGED':
        return 409;
      case 'NOT_ALLOWED':
        return 403;
      default:
        return 400;
    }
  }
}

async function findVisit(businessId: string, appointmentId: string) {
  const visit = await prisma.appointment.findFirst({
    where: { id: appointmentId, businessId },
    select: {
      id: true,
      staffId: true,
      clientId: true,
      startTime: true,
      endTime: true,
      status: true,
      checkedInAt: true,
      services: { select: { serviceId: true } },
      parts: VISIT_PARTS,
    },
  });
  if (!visit) {
    throw new VisitError('NOT_FOUND', 'That appointment could not be found.');
  }
  return visit;
}

function assertOpen(status: AppointmentStatus) {
  if (!holdsSlot(status)) {
    throw new VisitError(
      'FINISHED',
      'This appointment is finished or cancelled, so it can no longer change.'
    );
  }
}

/** The client has arrived. Doing it twice keeps the first time. */
export async function checkIn(
  businessId: string,
  appointmentId: string,
  now: Date = new Date()
): Promise<{ checkedInAt: Date }> {
  const visit = await findVisit(businessId, appointmentId);
  assertOpen(visit.status);
  if (visit.checkedInAt) return { checkedInAt: visit.checkedInAt };
  await prisma.appointment.update({
    where: { id: visit.id },
    data: { checkedInAt: now },
  });
  return { checkedInAt: now };
}

/** Undo a check-in made by mistake. */
export async function undoCheckIn(
  businessId: string,
  appointmentId: string
): Promise<void> {
  const visit = await findVisit(businessId, appointmentId);
  await prisma.appointment.update({
    where: { id: visit.id },
    data: { checkedInAt: null },
  });
}

export interface MoveRequest {
  businessId: string;
  appointmentId: string;
  staffId: string;
  /** `YYYY-MM-DD` and `HH:MM` on the salon's clock. */
  date: string;
  time: string;
  /** Owners and managers may move outside a stylist's hours. */
  anyTime: boolean;
  now?: Date;
}

async function stylistWindows(
  businessId: string,
  staffId: string,
  date: string,
  timezone: string
) {
  const weekday = dayOfWeekFor(date);
  const { startOfDay, endOfDay } = businessDayBounds(date, timezone);
  const [hours, holidays, stylist] = await Promise.all([
    prisma.businessHours.findUnique({
      where: { businessId_dayOfWeek: { businessId, dayOfWeek: weekday } },
      select: { openTime: true, closeTime: true, isClosed: true },
    }),
    prisma.businessHoliday.count({
      where: { businessId, date: { gte: startOfDay, lte: endOfDay } },
    }),
    prisma.staff.findFirst({
      where: { id: staffId, businessId },
      select: {
        staffAvailability: {
          where: { dayOfWeek: weekday },
          select: { startTime: true, endTime: true },
        },
        staffAvailabilityOverrides: {
          where: { date: new Date(`${date}T00:00:00.000Z`) },
          select: { isAvailable: true, startTime: true, endTime: true },
        },
        timeOffRequests: {
          where: {
            status: 'APPROVED',
            startDate: { lte: endOfDay },
            endDate: { gte: startOfDay },
          },
          select: { id: true },
        },
      },
    }),
  ]);
  if (!stylist) return [];
  return workingWindows(hours, {
    weekly: stylist.staffAvailability,
    override: stylist.staffAvailabilityOverrides[0] ?? null,
    away: holidays > 0 || stylist.timeOffRequests.length > 0,
  });
}

/**
 * Move a visit to another time, another stylist, or both. Its length stays
 * what it was. Returns where it was, so the caller can offer Undo — which is
 * a move back, under the same checks.
 */
export async function moveVisit(request: MoveRequest) {
  const { businessId, appointmentId, staffId, date, time } = request;
  const now = request.now ?? new Date();
  const visit = await findVisit(businessId, appointmentId);
  assertOpen(visit.status);

  const [{ timezone }, stylist] = await Promise.all([
    prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { timezone: true },
    }),
    prisma.staff.findFirst({
      where: { id: staffId, businessId, isActive: true },
      select: {
        displayName: true,
        services: { select: { serviceId: true } },
      },
    }),
  ]);
  if (!stylist) {
    throw new VisitError('NOT_FOUND', 'That stylist could not be found.');
  }
  const does = new Set(stylist.services.map(service => service.serviceId));
  if (!visit.services.every(service => does.has(service.serviceId))) {
    throw new VisitError(
      'CANNOT_DO_SERVICE',
      `${stylist.displayName} doesn’t do this service.`
    );
  }

  const length = visit.endTime.getTime() - visit.startTime.getTime();
  const startTime = businessTimeToInstant(date, time, timezone);
  const endTime = new Date(startTime.getTime() + length);

  if (startTime.getTime() < earliestStart('desk', now, 0).getTime()) {
    throw new VisitError('IN_THE_PAST', 'That time has already passed.');
  }
  if (!request.anyTime) {
    const windows = await stylistWindows(businessId, staffId, date, timezone);
    const start = clockMinutes(time);
    if (!withinWindows(windows, start, start + length / 60000)) {
      throw new VisitError(
        'OUTSIDE_HOURS',
        `${stylist.displayName} isn’t working then.`
      );
    }
  }

  const parts = moveParts(visit.parts, {
    startTime,
    from: visit.staffId,
    to: staffId,
  });
  const moved = await prisma.$transaction(async tx => {
    if (!(await claimSlot(tx, { businessId, parts, excludeId: visit.id }))) {
      return false;
    }
    await replaceParts(tx, visit.id, parts);
    await tx.appointment.update({
      where: { id: visit.id },
      data: { staffId, startTime, endTime },
    });
    await tx.appointmentService.updateMany({
      // A service a second stylist does stays theirs.
      where: {
        appointmentId: visit.id,
        OR: [{ assignedStaffId: visit.staffId }, { assignedStaffId: null }],
      },
      data: { assignedStaffId: staffId },
    });
    return true;
  });
  if (!moved) {
    throw new VisitError(
      'SLOT_TAKEN',
      `${stylist.displayName} already has someone then.`
    );
  }

  // Both stylists' days change when a visit crosses columns.
  for (const affected of new Set([visit.staffId, staffId])) {
    try {
      await AvailabilityCacheInvalidation.handleAppointmentEvent({
        type: 'appointment_updated',
        businessId,
        staffId: affected,
        clientId: visit.clientId ?? undefined,
        appointmentId: visit.id,
        affectedDate: startTime,
        metadata: {
          previousStartTime: visit.startTime,
          previousEndTime: visit.endTime,
          newStartTime: startTime,
          newEndTime: endTime,
        },
      });
    } catch (error) {
      console.error('Cache invalidation failed after a move:', error);
    }
  }

  return {
    from: { staffId: visit.staffId, startTime: visit.startTime },
    to: { staffId, startTime, endTime },
  };
}

/**
 * Move a visit from the status it was read with to another, and say so in
 * its history. Inside the caller's transaction, so a sale can be written
 * with it. Coming back to a status that holds its slot claims the slot
 * again: it may have been booked since.
 */
async function changeStatus(
  tx: Prisma.TransactionClient,
  businessId: string,
  visit: { id: string; status: AppointmentStatus; parts: VisitPart[] },
  to: AppointmentStatus,
  changedBy: string,
  reason: string
): Promise<void> {
  if (
    !holdsSlot(visit.status) &&
    holdsSlot(to) &&
    !(await claimSlot(tx, {
      businessId,
      parts: visit.parts,
      excludeId: visit.id,
    }))
  ) {
    throw new VisitError(
      'SLOT_TAKEN',
      'That time has been booked since. Book a new visit instead.'
    );
  }
  const now = new Date();
  // Only from the status it was read with: of two people changing it at
  // once, one is told.
  const { count } = await tx.appointment.updateMany({
    where: { id: visit.id, businessId, status: visit.status },
    data: {
      status: to,
      completedAt: to === 'COMPLETED' ? now : null,
      cancelledAt: to === 'CANCELLED' || to === 'NO_SHOW' ? now : null,
    },
  });
  if (count === 0) {
    throw new VisitError(
      'CHANGED',
      'Someone else just changed this visit. Open it again to see it as it is.'
    );
  }
  await tx.appointmentStatusHistory.create({
    data: {
      appointmentId: visit.id,
      businessId,
      oldStatus: visit.status,
      newStatus: to,
      changedBy,
      reason,
    },
  });
}

/** Cancel a visit; its slot is free at once. */
export async function cancelVisit(
  businessId: string,
  appointmentId: string,
  changedBy: string,
  reason = 'Cancelled from the calendar'
): Promise<{ previousStatus: AppointmentStatus }> {
  const visit = await findVisit(businessId, appointmentId);
  assertOpen(visit.status);
  await prisma.$transaction(tx =>
    changeStatus(tx, businessId, visit, 'CANCELLED', changedBy, reason)
  );
  return { previousStatus: visit.status };
}

/**
 * Undo a cancellation: back to the status it had, if its slot is still free.
 * Only a cancelled visit can be reinstated, and only as booked or confirmed.
 */
export async function reinstateVisit(
  businessId: string,
  appointmentId: string,
  changedBy: string,
  status: 'SCHEDULED' | 'CONFIRMED'
): Promise<void> {
  const visit = await findVisit(businessId, appointmentId);
  if (visit.status !== 'CANCELLED') {
    throw new VisitError(
      'NOT_ALLOWED',
      'Only a cancelled visit can come back.'
    );
  }
  await prisma.$transaction(tx =>
    changeStatus(
      tx,
      businessId,
      visit,
      status,
      changedBy,
      'Cancellation undone'
    )
  );
}

/**
 * How a visit ended (#266). Done from the day it is on, since a client may
 * come early; a no-show only once it should have started, and never for
 * someone who checked in.
 */
export async function finishVisit(
  businessId: string,
  appointmentId: string,
  changedBy: string,
  outcome: 'COMPLETED' | 'NO_SHOW',
  now: Date = new Date()
): Promise<void> {
  const visit = await findVisit(businessId, appointmentId);
  assertOpen(visit.status);
  if (outcome === 'NO_SHOW') {
    if (visit.checkedInAt) {
      throw new VisitError(
        'NOT_ALLOWED',
        'They checked in. Undo the check-in first if that was a mistake.'
      );
    }
    if (visit.startTime > now) {
      throw new VisitError('NOT_YET', 'This visit hasn’t started yet.');
    }
  } else {
    const { timezone } = await prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { timezone: true },
    });
    const { endOfDay } = businessDayBounds(salonToday(timezone, now), timezone);
    if (visit.startTime > endOfDay) {
      throw new VisitError('NOT_YET', 'This visit is on a later day.');
    }
  }
  await prisma.$transaction(tx =>
    changeStatus(
      tx,
      businessId,
      visit,
      outcome,
      changedBy,
      outcome === 'COMPLETED' ? 'Marked done' : 'Marked a no-show'
    )
  );
}

/**
 * Undo Done or No-show: back to the status it had before. Not once it's
 * paid for: the sale has to be voided first, or the visit could change
 * under it.
 */
export async function reopenVisit(
  businessId: string,
  appointmentId: string,
  changedBy: string
): Promise<{ status: AppointmentStatus }> {
  const visit = await findVisit(businessId, appointmentId);
  if (visit.status !== 'COMPLETED' && visit.status !== 'NO_SHOW') {
    throw new VisitError('NOT_ALLOWED', 'This visit is already open.');
  }
  const last = await prisma.appointmentStatusHistory.findFirst({
    where: { businessId, appointmentId: visit.id, newStatus: visit.status },
    orderBy: { createdAt: 'desc' },
    select: { oldStatus: true },
  });
  const status =
    last?.oldStatus && holdsSlot(last.oldStatus) ? last.oldStatus : 'SCHEDULED';
  await prisma.$transaction(async tx => {
    // First, since it locks the visit's row: a sale being taken right now
    // is either there to be found or finds the visit open.
    await changeStatus(tx, businessId, visit, status, changedBy, 'Reopened');
    const sale = await tx.sale.findFirst({
      where: { businessId, appointmentId: visit.id, voidedAt: null },
      select: { number: true },
    });
    if (sale) {
      throw new VisitError(
        'NOT_ALLOWED',
        `This visit is paid. Void sale ${sale.number} first.`
      );
    }
  });
  return { status };
}
