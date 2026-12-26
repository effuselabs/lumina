import type { PrismaClient } from '@prisma/client';

/**
 * The demo salon's fixed addresses: the three logins the seed creates, and the
 * salon's own contact details.
 *
 * All on `example.com`, which is reserved (RFC 2606), so no stranger can ever
 * receive what is sent there. Resend refuses it outright with a 422, so it
 * cannot count against the sending domain as a bounce either.
 *
 * They used to be on `lumina-demo.com`, an ordinary domain that anyone could
 * hold and that Lumina does not (#241).
 */
export const DEMO_PASSWORD = 'demo123';

export const DEMO_OWNER_EMAIL = 'owner@example.com';
export const DEMO_MIKE_EMAIL = 'mike@example.com';
export const DEMO_EMMA_EMAIL = 'emma@example.com';

export const DEMO_SALON_EMAIL = 'hello@example.com';
export const DEMO_SALON_WEBSITE = 'https://example.com';

const DEMO_LOGINS = [DEMO_OWNER_EMAIL, DEMO_MIKE_EMAIL, DEMO_EMMA_EMAIL];

const OLD_DOMAIN = 'lumina-demo.com';

const onOldDomain = (email: string) =>
  email.replace(/@example\.com$/, `@${OLD_DOMAIN}`);

/**
 * Move a database seeded before #241 to the addresses above. Returns the
 * logins it moved.
 *
 * The rows are renamed rather than recreated: a login keeps its id, so its
 * password, its salon and its stylist all stay, and nothing is left behind on
 * the old domain. The salon's contact details change only if they are still
 * the seed's, so anything typed into Settings survives.
 *
 * One transaction, so a database is never left half moved.
 */
export async function moveDemoAccounts(
  prisma: PrismaClient,
  salonSlug: string
): Promise<string[]> {
  return prisma.$transaction(async tx => {
    const moved: string[] = [];

    for (const email of DEMO_LOGINS) {
      const oldEmail = onOldDomain(email);
      const accounts = await tx.user.findMany({
        where: { email: { in: [oldEmail, email] } },
        select: { email: true },
      });
      if (!accounts.some(account => account.email === oldEmail)) continue;

      // Never merge two accounts, or take over one somebody else made.
      if (accounts.length > 1) {
        throw new Error(
          `Both ${oldEmail} and ${email} exist, so the demo login cannot ` +
            'move. Nothing was changed. Delete whichever is not in use, ' +
            'then seed again.'
        );
      }

      await tx.user.update({ where: { email: oldEmail }, data: { email } });
      moved.push(email);
    }

    await tx.business.updateMany({
      where: { slug: salonSlug, email: onOldDomain(DEMO_SALON_EMAIL) },
      data: { email: DEMO_SALON_EMAIL },
    });
    await tx.business.updateMany({
      where: { slug: salonSlug, website: `https://${OLD_DOMAIN}` },
      data: { website: DEMO_SALON_WEBSITE },
    });

    return moved;
  });
}
