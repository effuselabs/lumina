import type { Prisma } from '@prisma/client';

/**
 * A visit is stored as the stretches that hold a stylist's time (#277), and
 * everything that asks "is this stylist free?" asks here. The visit's own
 * start and end are when the client is in; a part is when a stylist is busy.
 * One part covers most visits.
 */

/** Statuses that hold a stylist's time. */
export const BLOCKING_STATUSES = [
  'SCHEDULED',
  'CONFIRMED',
  'IN_PROGRESS',
] satisfies Prisma.EnumAppointmentStatusFilter['in'];

/** Whether an appointment in this status occupies its slot. */
export function holdsSlot(status: string): boolean {
  return (BLOCKING_STATUSES as string[]).includes(status);
}

export interface VisitPart {
  staffId: string;
  startTime: Date;
  endTime: Date;
}

/** What to select to have a visit's parts, first to last. */
export const VISIT_PARTS = {
  select: { staffId: true, startTime: true, endTime: true },
  orderBy: { startTime: 'asc' },
} satisfies Prisma.Appointment$partsArgs;

/**
 * Parts that share any time with [from, until). Touching ends, one finishing
 * at 10:00 and the next starting at 10:00, don't overlap.
 */
export function partsWithin(staffId: string, from: Date, until: Date) {
  return {
    staffId,
    startTime: { lt: until },
    endTime: { gt: from },
  } satisfies Prisma.AppointmentPartWhereInput;
}

/** When these stylists are busy between two instants, earliest first. */
export function busyTimes(
  db: Prisma.TransactionClient,
  {
    businessId,
    staffIds,
    from,
    until,
    except,
  }: {
    businessId: string;
    staffIds: string[];
    from: Date;
    until: Date;
    /** A visit that is about to move, so it isn't in its own way. */
    except?: string;
  }
): Promise<VisitPart[]> {
  return db.appointmentPart.findMany({
    where: {
      staffId: { in: staffIds },
      startTime: { lt: until },
      endTime: { gt: from },
      appointment: {
        businessId,
        status: { in: BLOCKING_STATUSES },
        ...(except && { id: { not: except } }),
      },
    },
    ...VISIT_PARTS,
  });
}

/**
 * The same parts with the visit starting at `startTime`: gaps and lengths
 * keep. Parts of the stylist it moves from go to the one it moves to; a
 * second stylist's stay theirs. With `endTime`, whatever finishes last ends
 * then instead.
 */
export function moveParts(
  parts: VisitPart[],
  move: { startTime: Date; endTime?: Date; from?: string; to?: string }
): VisitPart[] {
  const first = Math.min(...parts.map(part => part.startTime.getTime()));
  const last = Math.max(...parts.map(part => part.endTime.getTime()));
  const by = move.startTime.getTime() - first;
  return parts.map(part => ({
    staffId: move.to && part.staffId === move.from ? move.to : part.staffId,
    startTime: new Date(part.startTime.getTime() + by),
    endTime:
      move.endTime && part.endTime.getTime() === last
        ? move.endTime
        : new Date(part.endTime.getTime() + by),
  }));
}

/** Store a visit's parts in place of the ones it had. */
export async function replaceParts(
  tx: Prisma.TransactionClient,
  appointmentId: string,
  parts: VisitPart[]
): Promise<void> {
  await tx.appointmentPart.deleteMany({ where: { appointmentId } });
  await tx.appointmentPart.createMany({
    data: parts.map(({ staffId, startTime, endTime }) => ({
      appointmentId,
      staffId,
      startTime,
      endTime,
    })),
  });
}
