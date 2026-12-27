import type { Prisma } from '@prisma/client';
import { BLOCKING_STATUSES, type VisitPart, partsWithin } from './visit-parts';

/**
 * Serialise appointment writes for one staff member until the transaction
 * ends.
 *
 * Checking for a clash and then inserting is only safe if nobody else can
 * insert in between. Read committed — Postgres's default — does not stop
 * that, and there is no row to lock yet, because the clashing appointment is
 * the one about to be written. An advisory lock keyed on the staff member
 * makes concurrent bookings for the same person queue, while bookings for
 * different people still run in parallel. It is released at commit or
 * rollback, so it cannot leak.
 */
async function lockStaffSchedule(
  tx: Prisma.TransactionClient,
  staffId: string
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${staffId}, 0))`;
}

interface Slot {
  businessId: string;
  /** The stretches the visit holds, and whose time each one is. */
  parts: VisitPart[];
  /** The visit itself when it moves, so it never clashes with where it is. */
  excludeId?: string;
  /**
   * An owner or manager has seen that someone is booked then and wants both
   * (#274). Whoever sets it has checked that; online never does.
   */
  over?: boolean;
}

/** Whether any part overlaps something its stylist already has. */
export async function hasOverlappingAppointment(
  tx: Prisma.TransactionClient,
  { businessId, parts, excludeId }: Slot
): Promise<boolean> {
  const clash = await tx.appointmentPart.findFirst({
    where: {
      OR: parts.map(part =>
        partsWithin(part.staffId, part.startTime, part.endTime)
      ),
      appointment: {
        businessId,
        status: { in: BLOCKING_STATUSES },
        ...(excludeId && { id: { not: excludeId } }),
      },
    },
    select: { id: true },
  });
  return Boolean(clash);
}

/** The staff member already has an appointment overlapping this one. */
export class SlotTakenError extends Error {
  constructor() {
    super('The staff member already has an appointment at this time');
    this.name = 'SlotTakenError';
  }
}

/**
 * Take the lock of every stylist the visit needs, then check the slot is
 * free. Call it inside the transaction that writes the appointment, before
 * the write: the lock is what makes the answer still true when the write
 * lands.
 *
 * Every path that puts an appointment into a slot — booking, rescheduling,
 * reinstating a cancelled one — goes through here.
 */
export async function claimSlot(
  tx: Prisma.TransactionClient,
  slot: Slot
): Promise<boolean> {
  // Always in the same order, so two shared visits can't wait on each other.
  const stylists = [...new Set(slot.parts.map(part => part.staffId))].sort();
  for (const staffId of stylists) await lockStaffSchedule(tx, staffId);
  return slot.over || !(await hasOverlappingAppointment(tx, slot));
}
