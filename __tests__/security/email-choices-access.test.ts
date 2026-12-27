/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { PATCH, POST } from '@/app/api/public/emails/[client]/route';
import { emailChoicesPath } from '@/lib/booking/email-choices-link';
import { visitPath } from '@/lib/booking/visit-link';
import { prisma } from '@/lib/prisma';
import { takeAttempt } from '@/lib/security/attempts';
import { NextRequest } from 'next/server';

/**
 * Choosing which emails you get needs no sign-in (#282), so the link is the
 * whole of the check: it opens one client's choices and changes nothing else.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: { client: { findUnique: jest.fn(), update: jest.fn() } },
}));
jest.mock('@/lib/security/attempts', () => ({
  ...jest.requireActual('@/lib/security/attempts'),
  takeAttempt: jest.fn(),
}));

const lastPart = (path: string) => path.split('/').at(-1)!;

const send = (
  handler: typeof PATCH | typeof POST,
  method: string,
  link: string,
  body?: unknown
) =>
  handler(
    new NextRequest(`http://localhost/api/public/emails/${link}`, {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ client: link }) }
  );

let link = '';
beforeEach(() => {
  jest.clearAllMocks();
  process.env.NEXTAUTH_SECRET = 'a-secret-for-this-test';
  link = lastPart(emailChoicesPath('ada'));
  asMock(takeAttempt).mockResolvedValue(true);
  asMock(prisma.client.findUnique).mockResolvedValue({
    businessId: 'salon',
    email: 'ada@example.com',
    emailReminders: true,
    emailMarketing: true,
    smsMarketing: true,
  });
  asMock(prisma.client.update).mockResolvedValue({
    emailReminders: false,
    emailMarketing: true,
  });
});

it('saves a choice, and answers with the choices alone', async () => {
  const response = await send(PATCH, 'PATCH', link, { reminders: false });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ reminders: false, offers: true });
  expect(prisma.client.update).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: 'ada' },
      data: { emailReminders: false },
    })
  );
});

it('takes a mail app’s own button as no more reminders, and nothing else', async () => {
  const response = await send(POST, 'POST', link);
  expect(response.status).toBe(200);
  expect(asMock(prisma.client.update).mock.calls[0][0].data).toEqual({
    emailReminders: false,
  });
});

it('opens nothing without a link we signed for it', async () => {
  const forAVisit = lastPart(visitPath('ada'));
  for (const forged of [
    'ada',
    `${link}x`,
    `bob.${link.split('.')[1]}`,
    forAVisit,
  ]) {
    const response = await send(PATCH, 'PATCH', forged, { reminders: false });
    expect(response.status).toBe(404);
  }
  expect(prisma.client.update).not.toHaveBeenCalled();
});

it.each([
  ['nothing', {}],
  ['another field', { reminders: false, email: 'eve@example.com' }],
  ['a word', { reminders: 'no' }],
])('refuses %s', async (_, body) => {
  expect((await send(PATCH, 'PATCH', link, body)).status).toBe(400);
  expect(prisma.client.update).not.toHaveBeenCalled();
});

it('stops someone who keeps at it', async () => {
  asMock(takeAttempt).mockResolvedValue(false);
  expect((await send(PATCH, 'PATCH', link, { offers: false })).status).toBe(
    429
  );
  expect(prisma.client.update).not.toHaveBeenCalled();
});
