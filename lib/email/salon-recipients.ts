import { prisma } from '@/lib/prisma';

/** Someone at the salon who should hear about a booking. */
export interface SalonRecipient {
  email: string;
  name: string;
}

/**
 * Who at the salon is emailed when a client books: the stylist booked, if
 * they have an account (#276), and every owner of the business, each once.
 *
 * Both lookups are scoped by `businessId`, so a staff id from another salon —
 * the public booking route takes it from the request body — finds nobody
 * rather than emailing a stranger.
 */
export async function salonRecipientsForBooking(
  businessId: string,
  staffId: string
): Promise<SalonRecipient[]> {
  const [staff, owners] = await Promise.all([
    prisma.staff.findFirst({
      where: { id: staffId, businessId },
      select: {
        displayName: true,
        user: { select: { email: true } },
      },
    }),
    prisma.businessUser.findMany({
      where: { businessId, role: 'OWNER' },
      select: { user: { select: { email: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const candidates: SalonRecipient[] = [
    ...(staff?.user
      ? [{ email: staff.user.email, name: staff.displayName }]
      : []),
    ...owners.map(({ user }) => ({
      email: user.email,
      name: user.name || 'there',
    })),
  ];

  const seen = new Set<string>();
  return candidates.filter(({ email }) => {
    const key = email.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
