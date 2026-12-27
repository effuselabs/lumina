import { prisma } from '@/lib/prisma';
import type { BusinessRole } from '@prisma/client';
import { z } from 'zod';

/**
 * A stylist's name, title, pay terms and role, as the Staff screen's details
 * form saves them. Only the fields named here can be written: the form's body
 * used to go to the database as it came, from anyone in the salon.
 */

const money = z.number().min(0).max(99_999_999.99).nullish();

export const staffDetailsSchema = z.strictObject({
  displayName: z.string().trim().min(1, 'A name is needed.').max(100),
  title: z.string().trim().max(100).nullish(),
  // Never OWNER: a salon changes hands on purpose, not through this form.
  role: z.enum(['STAFF', 'MANAGER']).optional(),
  employmentType: z.enum(['COMMISSION', 'CHAIR_RENTAL', 'HYBRID']),
  commissionRate: z.number().min(0).max(100).nullish(),
  chairRentalAmount: money,
  chairRentalPeriod: z.enum(['DAILY', 'WEEKLY', 'MONTHLY']).nullish(),
  baseSalary: money,
  isActive: z.boolean(),
});

export type StaffDetails = z.infer<typeof staffDetailsSchema>;

export type StaffDetailsResult =
  { ok: true } | { ok: false; reason: 'not-found' | 'not-allowed' };

/**
 * An owner may change anyone's details, and make anyone but an owner a
 * manager or not. A manager may change stylists' details, but nobody's role,
 * and not another manager's, an owner's or their own: pay is in here.
 */
export async function saveStaffDetails(
  actorRole: BusinessRole,
  businessId: string,
  staffId: string,
  { role, ...details }: StaffDetails
): Promise<StaffDetailsResult> {
  const stylist = await prisma.staff.findFirst({
    where: { id: staffId, businessId },
    select: { userId: true },
  });
  if (!stylist) return { ok: false, reason: 'not-found' };

  // No account (#276) or no longer a member: a stylist, with no role to give.
  const membership =
    stylist.userId === null
      ? null
      : await prisma.businessUser.findUnique({
          where: { businessId_userId: { businessId, userId: stylist.userId } },
          select: { id: true, role: true },
        });
  const currentRole = membership?.role ?? 'STAFF';
  const newRole = role !== undefined && role !== currentRole ? role : null;

  const allowed =
    actorRole === 'OWNER'
      ? !(newRole && currentRole === 'OWNER')
      : actorRole === 'MANAGER' && currentRole === 'STAFF' && !newRole;
  if (!allowed || (newRole && !membership)) {
    return { ok: false, reason: 'not-allowed' };
  }

  await prisma.$transaction([
    prisma.staff.update({ where: { id: staffId }, data: details }),
    ...(newRole && membership
      ? [
          prisma.businessUser.update({
            where: { id: membership.id },
            data: { role: newRole },
          }),
        ]
      : []),
  ]);
  return { ok: true };
}
