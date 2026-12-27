import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';

/**
 * Deleting one client, because they asked or because the salon has no more
 * use for their details (#71). Privacy law lets a client ask for it; tax law
 * has the salon keep its sales. So everything about the person goes, and what
 * was done, when and for how much stays, with nobody's name on it.
 */

/** Read as a name wherever a visit shows whose it was. */
const DELETED = 'Deleted client';

export type ForgetResult =
  | { ok: true }
  /** Visits still to come: the salon would be expecting nobody. */
  | { ok: false; toCome: number };

/** Null when the client isn't this salon's. */
export async function forgetClient(
  businessId: string,
  clientId: string,
  userId: string,
  now: Date = new Date()
): Promise<ForgetResult | null> {
  return prisma.$transaction(async tx => {
    // Locked, so nobody books them in between the count and the delete.
    const found = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM clients
      WHERE id = ${clientId} AND "businessId" = ${businessId}
      FOR UPDATE`;
    if (found.length === 0) return null;

    const theirs = { businessId, clientId };
    const toCome = await tx.appointment.count({
      where: {
        ...theirs,
        endTime: { gt: now },
        status: { in: ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'] },
      },
    });
    if (toCome > 0) return { ok: false, toCome };

    const visits = (
      await tx.appointment.findMany({ where: theirs, select: { id: true } })
    ).map(visit => visit.id);

    // "New appointment with Ana Lopez", in a stylist's notifications.
    await tx.$executeRaw`
      DELETE FROM staff_notifications
      WHERE "businessId" = ${businessId}
        AND metadata->>'appointmentId' = ANY(${visits})`;
    // The device and address each online booking came from.
    await tx.publicBookingAuditLog.updateMany({
      where: {
        businessId,
        OR: [{ clientId }, { appointmentId: { in: visits } }],
      },
      data: {
        clientId: null,
        sessionId: null,
        ipAddress: null,
        userAgent: null,
        referer: null,
        eventData: Prisma.DbNull,
      },
    });
    await tx.clientNotice.deleteMany({
      where: { appointmentId: { in: visits } },
    });
    await tx.campaignRecipient.deleteMany({ where: { clientId } });
    await tx.appointment.updateMany({
      where: theirs,
      data: {
        clientId: null,
        clientName: DELETED,
        clientEmail: null,
        clientPhone: null,
        notes: null,
        internalNotes: null,
        health: null,
        cancellationReason: null,
      },
    });
    // Their messages, preferences and reviews go with them; sales let go.
    await tx.client.delete({ where: { id: clientId } });
    // That it was done and by whom, never who it was.
    await tx.auditLog.create({
      data: {
        userId,
        businessId,
        action: 'CLIENT_DELETED',
        resourceType: 'client',
        resourceId: clientId,
        metadata: { visitsKept: visits.length },
      },
    });
    return { ok: true };
  });
}
