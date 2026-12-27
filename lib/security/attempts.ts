import { prisma } from '@/lib/prisma';
import { createHash } from 'crypto';

export { clientAddress } from './client-address';

/**
 * Counting tries at things worth guessing, in the database: a restart or a
 * second server mustn't hand out a fresh allowance.
 *
 * A window is fixed. It starts at the first try and ends on time however many
 * follow, so nobody who keeps trying is locked out for longer than it.
 */

interface Limit {
  key: string;
  most: number;
  minutes: number;
  /** Shared by several people, so one of them getting in doesn't clear it. */
  shared?: boolean;
}

/**
 * Signing in. Someone who mistypes gets ten tries. The account's own limit is
 * for guesses spread over many addresses, and is higher so that one stranger
 * can't lock a stylist out by themselves. The address's covers one machine
 * trying many accounts, and allows for a salon where everyone shares it.
 */
export function signInLimits(email: string, address: string | null): Limit[] {
  const account = email.trim().toLowerCase();
  return [
    { key: `sign-in:${account}:${address}`, most: 10, minutes: 15 },
    ...(address
      ? [
          {
            key: `sign-in-from:${address}`,
            most: 50,
            minutes: 15,
            shared: true,
          },
        ]
      : []),
    { key: `sign-in-to:${account}`, most: 40, minutes: 15 },
  ];
}

export const joinLimits = (token: string): Limit[] => [
  { key: `join:${token}`, most: 10, minutes: 15 },
];

/** One visit moved back and forth emails the whole salon each time (#84). */
export const visitChangeLimits = (appointmentId: string): Limit[] => [
  { key: `visit-change:${appointmentId}`, most: 10, minutes: 60 },
];

/**
 * Receipts go to any address the desk types (#284), so one sale can't fill an
 * inbox and one salon can't be used to email strangers all day.
 */
export const receiptLimits = (businessId: string, saleId: string): Limit[] => [
  { key: `receipt:${saleId}`, most: 5, minutes: 60 },
  { key: `receipts-from:${businessId}`, most: 300, minutes: 24 * 60 },
];

/** Someone's own email choices, which a page saves as they are ticked (#282). */
export const emailChoiceLimits = (clientId: string): Limit[] => [
  { key: `email-choice:${clientId}`, most: 30, minutes: 15 },
];

/**
 * Asking for a link to reset a password (#166). Counted whether or not there
 * is such an account, so being refused doesn't say. Each one is an email in
 * someone's inbox, so few; the account's own limit is higher, so that a
 * stranger can't use up someone's asks by themselves.
 */
export function resetLimits(email: string, address: string | null): Limit[] {
  const account = email.trim().toLowerCase();
  return [
    ...(address
      ? [{ key: `reset-from:${address}`, most: 20, minutes: 60 }]
      : []),
    { key: `reset:${account}:${address}`, most: 3, minutes: 15 },
    { key: `reset-to:${account}`, most: 10, minutes: 60 },
  ];
}

export const signUpLimits = (address: string | null): Limit[] =>
  address ? [{ key: `sign-up-from:${address}`, most: 20, minutes: 60 }] : [];

/** Kept as a hash: a list of who tried to sign in, and from where, is a leak. */
const stored = (key: string) => createHash('sha256').update(key).digest('hex');

/** Count one try against each limit in turn; false at the first that is over. */
export async function takeAttempt(
  limits: Limit[],
  now: Date = new Date()
): Promise<boolean> {
  for (const { key, most, minutes } of limits) {
    const at = now.toISOString();
    const resetsAt = new Date(now.getTime() + minutes * 60_000).toISOString();
    // One statement, so tries sent together are each counted. Times are UTC in
    // the column whatever zone the database session is in, as Prisma has them.
    const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
      WITH clock AS (
        SELECT ${at}::timestamptz AT TIME ZONE 'UTC' AS now,
               ${resetsAt}::timestamptz AT TIME ZONE 'UTC' AS ends
      )
      INSERT INTO "attempt_counts" AS tried ("key", "count", "resetsAt")
      SELECT ${stored(key)}, 1, clock.ends FROM clock
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN tried."resetsAt" <= (SELECT now FROM clock)
          THEN 1 ELSE tried."count" + 1 END,
        "resetsAt" = CASE WHEN tried."resetsAt" <= (SELECT now FROM clock)
          THEN excluded."resetsAt" ELSE tried."resetsAt" END
      RETURNING "count"`;
    if (count > most) return false;
    if (count === 1) {
      await prisma.attemptCount.deleteMany({
        where: { resetsAt: { lte: now } },
      });
    }
  }
  return true;
}

/** They got in: forget their tries, and give back the one on a shared limit. */
export async function clearAttempts(limits: Limit[]): Promise<void> {
  const keys = (shared: boolean) =>
    limits
      .filter(limit => Boolean(limit.shared) === shared)
      .map(limit => stored(limit.key));
  await prisma.$transaction([
    prisma.attemptCount.deleteMany({ where: { key: { in: keys(false) } } }),
    prisma.attemptCount.updateMany({
      where: { key: { in: keys(true) }, count: { gt: 0 } },
      data: { count: { decrement: 1 } },
    }),
  ]);
}
