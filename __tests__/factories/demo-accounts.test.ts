import { readFileSync } from 'fs';
import { join } from 'path';
import { DEMO_SALON_EMAIL, moveDemoAccounts } from '@/prisma/demo-accounts';
import type { PrismaClient } from '@prisma/client';

/**
 * The demo logins were on a domain that is not ours (#241). Staging already
 * held them, so the seed moves them; these pin that it renames the accounts it
 * means to and nothing else.
 */
const SLUG = 'lumina-demo-salon';

interface SalonFilter {
  slug: string;
  email?: string;
  website?: string;
}

function database(
  emails: string[],
  salon = {
    slug: SLUG,
    email: 'hello@lumina-demo.com',
    website: 'https://lumina-demo.com',
  }
) {
  const users = emails.map((email, index) => ({ id: `user-${index}`, email }));
  const tx = {
    user: {
      findMany: async ({ where }: { where: { email: { in: string[] } } }) =>
        users.filter(user => where.email.in.includes(user.email)),
      update: async ({
        where,
        data,
      }: {
        where: { email: string };
        data: { email: string };
      }) => {
        const user = users.find(row => row.email === where.email);
        if (!user) throw new Error(`No account ${where.email}`);
        return Object.assign(user, data);
      },
    },
    business: {
      updateMany: async ({
        where,
        data,
      }: {
        where: SalonFilter;
        data: Partial<SalonFilter>;
      }) => {
        const matches = Object.entries(where).every(
          ([key, value]) => salon[key as keyof SalonFilter] === value
        );
        if (matches) Object.assign(salon, data);
        return { count: matches ? 1 : 0 };
      },
    },
  };
  const prisma = {
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
  } as unknown as PrismaClient;
  return { prisma, users, salon };
}

const OLD_LOGINS = ['owner', 'mike', 'emma'].map(
  name => `${name}@lumina-demo.com`
);

describe('moving the demo accounts off a domain that is not ours', () => {
  it('renames each login in place and leaves everyone else alone', async () => {
    const { prisma, users } = database([...OLD_LOGINS, 'jo@realsalon.ca']);

    const moved = await moveDemoAccounts(prisma, SLUG);

    expect(moved).toEqual([
      'owner@example.com',
      'mike@example.com',
      'emma@example.com',
    ]);
    expect(users).toEqual([
      { id: 'user-0', email: 'owner@example.com' },
      { id: 'user-1', email: 'mike@example.com' },
      { id: 'user-2', email: 'emma@example.com' },
      { id: 'user-3', email: 'jo@realsalon.ca' },
    ]);
  });

  it("moves the salon's own address and website too", async () => {
    const { prisma, salon } = database(OLD_LOGINS);

    await moveDemoAccounts(prisma, SLUG);

    expect(salon).toMatchObject({
      email: DEMO_SALON_EMAIL,
      website: 'https://example.com',
    });
  });

  it('keeps contact details somebody typed into Settings', async () => {
    const { prisma, salon } = database(OLD_LOGINS, {
      slug: SLUG,
      email: 'front-desk@realsalon.ca',
      website: 'https://realsalon.ca',
    });

    await moveDemoAccounts(prisma, SLUG);

    expect(salon.email).toBe('front-desk@realsalon.ca');
    expect(salon.website).toBe('https://realsalon.ca');
  });

  it('does nothing on a fresh database, or the second time', async () => {
    const fresh = database([]);
    expect(await moveDemoAccounts(fresh.prisma, SLUG)).toEqual([]);

    const seeded = database(OLD_LOGINS);
    await moveDemoAccounts(seeded.prisma, SLUG);
    expect(await moveDemoAccounts(seeded.prisma, SLUG)).toEqual([]);
  });

  it('stops rather than merge with an account that has the new address', async () => {
    const { prisma } = database(['owner@lumina-demo.com', 'owner@example.com']);

    await expect(moveDemoAccounts(prisma, SLUG)).rejects.toThrow(
      /Both owner@lumina-demo\.com and owner@example\.com exist/
    );
  });

  it('runs before the seed looks the logins up', () => {
    // After the upserts, the old accounts would stay beside a second set.
    const seed = readFileSync(join(process.cwd(), 'prisma/seed.ts'), 'utf8');
    const move = seed.indexOf('await moveDemoAccounts(');
    expect(move).toBeGreaterThan(-1);
    expect(move).toBeLessThan(seed.indexOf('await prisma.user.upsert('));
  });
});
