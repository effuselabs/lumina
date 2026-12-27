import { appUrl } from '@/lib/app-url';
import { sendPasswordReset } from '@/lib/email/password-reset';
import { prisma } from '@/lib/prisma';
import { hash } from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';

/**
 * Choosing a new password from a link by email (#166).
 *
 * The link is the key to the account, so it goes to the account's own address
 * and nowhere else: never logged, never in an answer, and kept here only as a
 * hash. Like an invitation's, its token comes after a `#`, which a browser
 * keeps to itself, so no request log holds it either.
 */

const VALID_FOR_MS = 60 * 60 * 1000;

const hashed = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/**
 * Email a link, if there is such an account. Says nothing about whether there
 * was: the caller has already answered, the same way for everyone.
 */
export async function sendResetLink(
  email: string,
  now: Date = new Date()
): Promise<void> {
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true, email: true, name: true },
  });
  await prisma.passwordReset.deleteMany({ where: { expiresAt: { lte: now } } });
  if (!user) return;

  const token = randomBytes(32).toString('hex');
  await prisma.passwordReset.create({
    data: {
      userId: user.id,
      tokenHash: hashed(token),
      expiresAt: new Date(now.getTime() + VALID_FOR_MS),
    },
  });
  await sendPasswordReset(user.email, {
    name: user.name,
    email: user.email,
    link: appUrl(`/auth/reset-password#token=${token}`),
  });
}

/**
 * Change the password, end every session begun with the old one, and use up
 * every link the account was sent. Null when the link has been used, has run
 * out, or was never ours; otherwise the email to sign in with.
 */
export async function resetPassword(
  token: string,
  password: string,
  now: Date = new Date()
): Promise<string | null> {
  const open = { tokenHash: hashed(token), expiresAt: { gt: now } };
  const reset = await prisma.passwordReset.findFirst({
    where: open,
    select: { userId: true },
  });
  if (!reset) return null;
  const newPassword = await hash(password, 12);

  return prisma.$transaction(async tx => {
    // Claimed first, so one link can't be used twice at once.
    const { count } = await tx.passwordReset.deleteMany({ where: open });
    if (count === 0) return null;
    await tx.passwordReset.deleteMany({ where: { userId: reset.userId } });
    const { email } = await tx.user.update({
      where: { id: reset.userId },
      data: { password: newPassword, passwordChangedAt: now },
      select: { email: true },
    });
    return email;
  });
}
