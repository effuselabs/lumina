/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { GET } from '@/app/api/businesses/[businessId]/search/route';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { NextRequest } from 'next/server';

/**
 * The ⌘K search (#105) finds clients, visits, services and stylists in this
 * salon only, and a shared front-desk device gets clients by initial.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: jest.fn(),
    businessUser: { findUnique: jest.fn() },
    business: { findUnique: jest.fn() },
    client: { findMany: jest.fn() },
    service: { findMany: jest.fn() },
    staff: { findMany: jest.fn() },
    appointment: { findMany: jest.fn() },
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const params = { params: Promise.resolve({ businessId: SALON }) };
const search = (q: string, headers: Record<string, string> = {}) =>
  GET(
    new NextRequest(
      `http://localhost/api/businesses/${SALON}/search?${new URLSearchParams({ q })}`,
      { headers }
    ),
    params
  );

function member(role: string | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'person' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.$queryRaw).mockResolvedValue([]);
  asMock(prisma.business.findUnique).mockResolvedValue({
    timezone: 'America/Winnipeg',
  });
  asMock(prisma.client.findMany).mockResolvedValue([
    { id: 'c1', firstName: 'Amber', lastName: 'Martinez', phone: null },
  ]);
  asMock(prisma.service.findMany).mockResolvedValue([]);
  asMock(prisma.staff.findMany).mockResolvedValue([]);
  asMock(prisma.appointment.findMany).mockResolvedValue([
    {
      id: 'v1',
      startTime: new Date('2026-12-12T20:30:00Z'),
      clientName: null,
      client: { firstName: 'Amber', lastName: 'Martinez' },
      staff: { displayName: 'Emma' },
      services: [{ serviceName: 'Cut' }],
    },
  ]);
});

it('refuses someone from another salon', async () => {
  member(null);
  expect((await search('amb')).status).toBe(403);
  expect(prisma.client.findMany).not.toHaveBeenCalled();
});

it('searches this salon only, every kind', async () => {
  member('STAFF');
  const body = await (await search('amb')).json();
  expect(body.clients[0]).toMatchObject({ lastName: 'Martinez' });
  expect(body.visits[0]).toMatchObject({ date: '2026-12-12', stylist: 'Emma' });
  for (const model of [prisma.client, prisma.service, prisma.staff]) {
    expect(asMock(model.findMany).mock.calls[0][0].where).toMatchObject({
      businessId: SALON,
    });
  }
  for (const call of asMock(prisma.appointment.findMany).mock.calls) {
    expect(call[0].where).toMatchObject({
      businessId: SALON,
      OR: [
        { clientId: { in: ['c1'] } },
        { clientName: { contains: 'amb', mode: 'insensitive' } },
      ],
    });
  }
});

it('gives a shared device clients by initial', async () => {
  member('STAFF');
  const body = await (
    await search('amb', { cookie: 'lumina-shared-device=1' })
  ).json();
  expect(JSON.stringify(body)).not.toContain('Martinez');
  expect(body.clients[0].lastName).toBe('M.');
  expect(body.visits[0].lastName).toBe('M.');
});
