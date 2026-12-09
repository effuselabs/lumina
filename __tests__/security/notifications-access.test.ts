/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import {
  GET,
  PATCH,
} from '@/app/api/businesses/[businessId]/notifications/route';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import { NextRequest } from 'next/server';

/**
 * A stylist's notifications (#104) name their clients, so the route answers
 * only members of the salon, and each member only with their own: every
 * query is scoped to the salon proved by the session and to the caller's
 * own stylist record there, so another stylist's ids match nothing.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    businessUser: { findUnique: jest.fn() },
    business: { findUniqueOrThrow: jest.fn() },
    staff: { findFirst: jest.fn() },
    staffNotification: {
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
    },
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const OTHERS = 'clnoticebbbbbbbbbbbbbbbbb';
const url = `http://localhost/api/businesses/${SALON}/notifications`;
const params = { params: Promise.resolve({ businessId: SALON }) };

const patch = (body: unknown) =>
  PATCH(
    new NextRequest(url, { method: 'PATCH', body: JSON.stringify(body) }),
    params
  );

function signedIn(role: 'OWNER' | 'STAFF' | null, stylist: string | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'user-1' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
  asMock(prisma.staff.findFirst).mockResolvedValue(
    stylist ? { id: stylist } : null
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.business.findUniqueOrThrow).mockResolvedValue({
    timezone: 'America/Winnipeg',
  });
  asMock(prisma.staffNotification.findMany).mockResolvedValue([]);
  asMock(prisma.staffNotification.count).mockResolvedValue(0);
});

it('answers someone signed out with 401', async () => {
  asMock(auth).mockResolvedValue(null);
  const responses = await Promise.all([
    GET(new NextRequest(url), params),
    patch({ all: true }),
  ]);
  expect(responses.map(response => response.status)).toEqual([401, 401]);
  expect(prisma.staffNotification.findMany).not.toHaveBeenCalled();
});

it('answers someone from another salon with 403, and reads nothing', async () => {
  signedIn(null, 'clemmaaaaaaaaaaaaaaaaaaaa');
  const responses = await Promise.all([
    GET(new NextRequest(url), params),
    patch({ all: true }),
  ]);
  expect(responses.map(response => response.status)).toEqual([403, 403]);
  expect(prisma.staff.findFirst).not.toHaveBeenCalled();
  expect(prisma.staffNotification.findMany).not.toHaveBeenCalled();
  expect(prisma.staffNotification.updateMany).not.toHaveBeenCalled();
});

it("reads only the caller's own, in this salon", async () => {
  signedIn('STAFF', 'clemmaaaaaaaaaaaaaaaaaaaa');
  const response = await GET(new NextRequest(url), params);
  expect(response.status).toBe(200);
  expect(prisma.staff.findFirst).toHaveBeenCalledWith({
    where: { businessId: SALON, userId: 'user-1' },
    select: { id: true },
  });
  expect(prisma.staffNotification.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { businessId: SALON, staffId: 'clemmaaaaaaaaaaaaaaaaaaaa' },
    })
  );
});

it("marks read only the caller's own: another stylist's id matches nothing", async () => {
  signedIn('STAFF', 'clemmaaaaaaaaaaaaaaaaaaaa');
  const response = await patch({ ids: [OTHERS] });
  expect(response.status).toBe(200);
  expect(prisma.staffNotification.updateMany).toHaveBeenCalledWith({
    where: {
      businessId: SALON,
      staffId: 'clemmaaaaaaaaaaaaaaaaaaaa',
      isRead: false,
      id: { in: [OTHERS] },
    },
    data: { isRead: true },
  });
});

it('gives a member who is not a stylist an empty list, and changes nothing', async () => {
  signedIn('OWNER', null);
  const response = await GET(new NextRequest(url), params);
  expect(await response.json()).toEqual({ unread: 0, notices: [] });
  expect((await patch({ all: true })).status).toBe(200);
  expect(prisma.staffNotification.findMany).not.toHaveBeenCalled();
  expect(prisma.staffNotification.updateMany).not.toHaveBeenCalled();
});

it('refuses a body that says nothing, or ids that are not ids', async () => {
  signedIn('STAFF', 'clemmaaaaaaaaaaaaaaaaaaaa');
  expect((await patch({})).status).toBe(400);
  expect((await patch({ ids: ['1 OR 1=1'] })).status).toBe(400);
  expect((await patch({ ids: [] })).status).toBe(400);
  expect(prisma.staffNotification.updateMany).not.toHaveBeenCalled();
});
