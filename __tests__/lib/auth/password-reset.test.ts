/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { POST as forgot } from '@/app/api/auth/forgot-password/route';
import { isSessionOver } from '@/lib/auth/session-over';
import { sendPasswordReset } from '@/lib/email/password-reset';
import { canSendEmail } from '@/lib/email/provider';
import { prisma } from '@/lib/prisma';
import { takeAttempt } from '@/lib/security/attempts';
import { resetPassword, sendResetLink } from '@/lib/services/password-reset';
import { compare } from 'bcryptjs';
import { createHash } from 'crypto';
import { NextRequest } from 'next/server';

/**
 * A forgotten password (#166): the link works once and for an hour, asking
 * for one says nothing about who has an account, and changing the password
 * ends every session begun with the old one.
 */

jest.mock('@/lib/prisma', () => {
  const prisma = {
    user: { findFirst: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    passwordReset: {
      create: jest.fn(),
      findFirst: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  return { prisma };
});
jest.mock('@/lib/email/password-reset', () => ({
  sendPasswordReset: jest.fn(),
}));
jest.mock('@/lib/email/provider', () => ({ canSendEmail: jest.fn() }));
jest.mock('@/lib/security/attempts', () => ({
  ...jest.requireActual('@/lib/security/attempts'),
  takeAttempt: jest.fn(),
}));
const later: (() => unknown)[] = [];
jest.mock('next/server', () => ({
  ...jest.requireActual('next/server'),
  after: (work: () => unknown) => later.push(work),
}));

const NOW = new Date('2026-12-07T15:00:00Z');
const hashOf = (token: string) =>
  createHash('sha256').update(token).digest('hex');

beforeEach(() => {
  jest.clearAllMocks();
  later.length = 0;
  process.env.NEXT_PUBLIC_APP_URL = 'https://salon.test';
  asMock(canSendEmail).mockReturnValue(true);
  asMock(takeAttempt).mockResolvedValue(true);
  asMock(prisma.$transaction).mockImplementation(work =>
    (work as unknown as (tx: typeof prisma) => unknown)(prisma)
  );
  asMock(prisma.passwordReset.deleteMany).mockResolvedValue({ count: 1 });
  asMock(prisma.user.findFirst).mockResolvedValue({
    id: 'ada',
    email: 'ada@example.com',
    name: 'Ada',
  });
  asMock(prisma.user.update).mockResolvedValue({ email: 'ada@example.com' });
});

describe('asking for a link', () => {
  const ask = (email: string) =>
    forgot(
      new NextRequest('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      })
    );

  it('answers the same for an account and for none, before looking', async () => {
    const known = await ask('ada@example.com');
    asMock(prisma.user.findFirst).mockResolvedValue(null);
    const unknown = await ask('nobody@example.com');

    expect(unknown.status).toBe(known.status);
    expect(await unknown.json()).toEqual(await known.json());
    expect(prisma.user.findFirst).not.toHaveBeenCalled();
    expect(later).toHaveLength(2);
  });

  it('counts tries before anything else', async () => {
    asMock(takeAttempt).mockResolvedValue(false);
    expect((await ask('ada@example.com')).status).toBe(429);
    expect(later).toHaveLength(0);
  });

  it('says so when this server can’t email', async () => {
    asMock(canSendEmail).mockReturnValue(false);
    expect((await ask('ada@example.com')).status).toBe(503);
  });

  it('emails the account’s own address, and keeps only a hash', async () => {
    await sendResetLink('ADA@example.com', NOW);
    const [to, { link }] = asMock(sendPasswordReset).mock.calls[0];
    expect(to).toBe('ada@example.com');
    const [address, token] = link.split('#token=');
    expect(address).toBe('https://salon.test/auth/reset-password');
    expect(prisma.passwordReset.create).toHaveBeenCalledWith({
      data: {
        userId: 'ada',
        tokenHash: hashOf(token),
        expiresAt: new Date('2026-12-07T16:00:00Z'),
      },
    });
  });

  it('emails nobody when there is no account', async () => {
    asMock(prisma.user.findFirst).mockResolvedValue(null);
    await sendResetLink('nobody@example.com', NOW);
    expect(sendPasswordReset).not.toHaveBeenCalled();
    expect(prisma.passwordReset.create).not.toHaveBeenCalled();
  });
});

describe('using the link', () => {
  it('changes the password and uses up every link', async () => {
    asMock(prisma.passwordReset.findFirst).mockResolvedValue({ userId: 'ada' });
    expect(await resetPassword('a-token', 'a new password', NOW)).toBe(
      'ada@example.com'
    );
    const { where, data } = asMock(prisma.user.update).mock.calls[0][0];
    expect(where).toEqual({ id: 'ada' });
    expect(data.passwordChangedAt).toBe(NOW);
    expect(await compare('a new password', data.password as string)).toBe(true);
    expect(prisma.passwordReset.deleteMany).toHaveBeenLastCalledWith({
      where: { userId: 'ada' },
    });
  });

  it('refuses one that has run out, or was never sent', async () => {
    asMock(prisma.passwordReset.findFirst).mockResolvedValue(null);
    expect(await resetPassword('a-token', 'a new password', NOW)).toBeNull();
    expect(prisma.passwordReset.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tokenHash: hashOf('a-token'), expiresAt: { gt: NOW } },
      })
    );
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('works for one of two uses at the same moment', async () => {
    asMock(prisma.passwordReset.findFirst).mockResolvedValue({ userId: 'ada' });
    asMock(prisma.passwordReset.deleteMany).mockResolvedValue({ count: 0 });
    expect(await resetPassword('a-token', 'a new password', NOW)).toBeNull();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});

describe('a session from before', () => {
  const changedAt = (passwordChangedAt: Date | null) =>
    asMock(prisma.user.findUnique).mockResolvedValue({ passwordChangedAt });

  it('is over once the password changes, and one from after is not', async () => {
    changedAt(NOW);
    expect(await isSessionOver('ada', NOW.getTime() - 1)).toBe(true);
    expect(await isSessionOver('ada')).toBe(true);
    expect(await isSessionOver('ada', NOW.getTime() + 1)).toBe(false);
  });

  it('goes on when the password never changed', async () => {
    changedAt(null);
    expect(await isSessionOver('ada', 1)).toBe(false);
  });

  it('is over when the account is gone', async () => {
    asMock(prisma.user.findUnique).mockResolvedValue(null);
    expect(await isSessionOver('ada', NOW.getTime())).toBe(true);
  });

  it('is left alone when the database can’t say', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    asMock(prisma.user.findUnique).mockRejectedValue(new Error('Down'));
    expect(await isSessionOver('ada', 1)).toBe(false);
  });
});
