import { prisma } from '@/lib/prisma';

export type RemovedFromTeam =
  { ok: true } | { ok: false; reason: 'not-found' | 'owner' };

/**
 * Take someone off the team. Every page and route reads the membership, so
 * deleting it ends their access on their next request, on every device. The
 * staff row stays, inactive: their past visits and pay hang from it, and so
 * do the visits still to come, for the salon to move. Someone who never
 * signed in (#276) has no membership to end, only the row.
 */
export async function removeFromTeam(
  businessId: string,
  staffId: string
): Promise<RemovedFromTeam> {
  const stylist = await prisma.staff.findFirst({
    where: { id: staffId, businessId },
    select: { userId: true, isActive: true },
  });
  if (!stylist) return { ok: false, reason: 'not-found' };
  const { userId } = stylist;
  const membership =
    userId === null
      ? null
      : await prisma.businessUser.findUnique({
          where: { businessId_userId: { businessId, userId } },
          select: { role: true },
        });
  const onTeam = userId === null ? stylist.isActive : membership !== null;
  if (!onTeam) return { ok: false, reason: 'not-found' };
  if (membership?.role === 'OWNER') return { ok: false, reason: 'owner' };

  await prisma.$transaction([
    ...(userId === null
      ? []
      : [prisma.businessUser.deleteMany({ where: { businessId, userId } })]),
    prisma.staff.update({
      where: { id: staffId },
      data: { isActive: false, endDate: new Date() },
    }),
    // An invitation they haven't taken up would let them back in, and so
    // would a cancelled one put back.
    prisma.staffInvitation.deleteMany({
      where: { businessId, staffId, status: { not: 'ACCEPTED' } },
    }),
  ]);
  return { ok: true };
}
