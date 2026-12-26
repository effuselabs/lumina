/**
 * @jest-environment node
 */
import { POST } from '@/app/api/auth/reset-password/route';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import { NextRequest } from 'next/server';
import { inspect } from 'util';

jest.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: jest.fn() },
    verificationToken: { create: jest.fn() },
  },
}));

/** A reset token sets a password, so no log or answer may hold it (#247). */
it('keeps a password reset token out of the log and the answer', async () => {
  const logged: string[] = [];
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    jest
      .spyOn(console, level)
      .mockImplementation((...args) => void logged.push(inspect(args)));
  }
  asMock(prisma.user.findUnique).mockResolvedValue({ id: 'someone' });

  const response = await POST(
    new NextRequest('http://localhost/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'someone@example.com' }),
    })
  );
  jest.restoreAllMocks();

  const { token } = asMock(prisma.verificationToken.create).mock.calls[0][0]
    .data;
  expect(token).toHaveLength(64);
  expect(await response.text()).not.toContain(token);
  expect(logged.join()).not.toContain(token);
});
