import { prisma } from '@/lib/prisma';

export type RemovedFromTeam =
  { ok: true } | { ok: false; reason: 'not-found' | 'owner' };

/**
 * Take someone off the team. Every page and route reads the membership, so
 * deleting it ends their access on their next request, on every device. The
 * staff row stays, inactive: their past visits and pay hang from it, and so
 * do the visits still to come, for the salon to move.
 */
export async function removeFromTeam(
  businessId: string,
  staffId: string
): Promise<RemovedFromTeam> {
  const stylist = await prisma.staff.findFirst({
    where: { id: staffId, businessId },
    select: { userId: true },
  });
  const membership =
    stylist &&
    (await prisma.businessUser.findUnique({
      where: { businessId_userId: { businessId, userId: stylist.userId } },
      select: { id: true, role: true },
    }));
  if (!membership) return { ok: false, reason: 'not-found' };
  if (membership.role === 'OWNER') return { ok: false, reason: 'owner' };

  await prisma.$transaction([
    prisma.businessUser.deleteMany({ where: { id: membership.id } }),
    prisma.staff.update({
      where: { id: staffId },
      data: { isActive: false, endDate: new Date() },
    }),
  ]);
  return { ok: true };
}
