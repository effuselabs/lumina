import { earliestStart } from '@/lib/booking/booking-rules';
import {
  clockMinutes,
  withinWindows,
  workingWindows,
} from '@/lib/calendar/working-hours';
import { prisma } from '@/lib/prisma';
import { AppointmentStatus } from '@prisma/client';
import { AvailabilityCacheInvalidation } from './availability-cache-invalidation';
import { AppointmentStatusManager } from './appointment-status-manager';
import {
  businessDayBounds,
  businessTimeToInstant,
  dayOfWeekFor,
} from './business-time';
import { claimSlot } from './staff-schedule-lock';
import { VISIT_PARTS, holdsSlot, moveParts, replaceParts } from './visit-parts';

/**
 * What staff do to a booked visit from the calendar (#160): check the client
 * in, move it, cancel it, and undo each. Every function takes a business id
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

const statusManager = new AppointmentStatusManager();

/** Cancel a visit; its slot is free at once. */
export async function cancelVisit(
  businessId: string,
  appointmentId: string,
  changedBy: string,
  reason?: string
): Promise<{ previousStatus: AppointmentStatus }> {
  const visit = await findVisit(businessId, appointmentId);
  assertOpen(visit.status);
  const result = await statusManager.updateStatus(
    visit.id,
    AppointmentStatus.CANCELLED,
    businessId,
    { changedBy, reason: reason ?? 'Cancelled from the calendar' }
  );
  if (!result.success) {
    throw new VisitError(
      'FINISHED',
      result.error ?? 'It could not be cancelled.'
    );
  }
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
  if (visit.status !== AppointmentStatus.CANCELLED) {
    throw new VisitError(
      'NOT_ALLOWED',
      'Only a cancelled visit can come back.'
    );
  }
  const result = await statusManager.updateStatus(
    visit.id,
    status,
    businessId,
    // CANCELLED → CONFIRMED is not a transition the workflow offers, but
    // undoing a cancel restores what was there; the slot is still claimed.
    { changedBy, reason: 'Cancellation undone', skipValidation: true }
  );
  if (!result.success) {
    throw new VisitError(
      'SLOT_TAKEN',
      result.error ?? 'That time has been booked since.'
    );
  }
}
