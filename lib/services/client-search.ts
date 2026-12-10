import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';

/**
 * Which of a salon's clients match what was typed: every word must match the
 * start of a first name, a last name or an email, or appear in the phone
 * number's digits. "sar le" finds Sarah Lee; "4155" finds her by phone. The
 * booking sheet (#159) and the client book (#164) search the same way.
 */
export async function clientSearchWhere(
  businessId: string,
  query: string
): Promise<Prisma.ClientWhereInput | null> {
  const words = query.trim().split(/\s+/).filter(Boolean).slice(0, 4);
  if (words.length === 0) return null;

  // Phones may be stored as typed — "(555) 123-4567" — so digits are compared
  // with everything else stripped, which Prisma's filters cannot say.
  const phoneMatches = async (digits: string) =>
    (
      await prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM clients
        WHERE "businessId" = ${businessId}
          AND regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') LIKE ${`%${digits}%`}
        LIMIT 50`
    ).map(row => row.id);

  const conditions: Prisma.ClientWhereInput[] = await Promise.all(
    words.map(async word => {
      const digits = word.replace(/\D/g, '');
      const byPhone =
        digits.length >= 3 &&
        digits.length === word.replace(/[\s()+.-]/g, '').length
          ? [{ id: { in: await phoneMatches(digits) } }]
          : [];
      return {
        OR: [
          { firstName: { startsWith: word, mode: 'insensitive' as const } },
          { lastName: { startsWith: word, mode: 'insensitive' as const } },
          { email: { startsWith: word, mode: 'insensitive' as const } },
          ...byPhone,
        ],
      };
    })
  );
  return { businessId, AND: conditions };
}
