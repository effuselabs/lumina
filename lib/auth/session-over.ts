import { prisma } from '@/lib/prisma';

/**
 * Whether a session has ended since it began: its password was changed, or
 * its account is gone (#166).
 *
 * A database that can't answer ends nobody's session. It can't answer
 * anything else either, so nothing is shown meanwhile, and signing the whole
 * salon out for a blip would help no one.
 */
export async function isSessionOver(
  userId: string,
  signedInAt = 0
): Promise<boolean> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { passwordChangedAt: true },
    });
    return !user || signedInAt < (user.passwordChangedAt?.getTime() ?? 0);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('[auth] A session couldn’t be checked', error);
    return false;
  }
}
