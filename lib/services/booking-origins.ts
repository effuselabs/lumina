import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';

/** Long enough to look into abuse of a booking page, and no longer. */
const KEPT_DAYS = 90;

/**
 * Where an online booking came from, the address and the browser, is kept to
 * stop abuse and says a lot about a person. It goes after 90 days; that a
 * booking was made, and how risky it looked, stays (#71).
 */
export async function forgetOldOrigins(now: Date = new Date()): Promise<void> {
  await prisma.publicBookingAuditLog.updateMany({
    where: {
      createdAt: { lt: new Date(now.getTime() - KEPT_DAYS * 86_400_000) },
      OR: [
        { ipAddress: { not: null } },
        { userAgent: { not: null } },
        { referer: { not: null } },
        { sessionId: { not: null } },
        { eventData: { not: Prisma.DbNull } },
      ],
    },
    data: {
      ipAddress: null,
      userAgent: null,
      referer: null,
      sessionId: null,
      eventData: Prisma.DbNull,
    },
  });
}
