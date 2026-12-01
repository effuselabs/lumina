/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { POST } from '@/app/api/services/route';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { NextRequest } from 'next/server';

/**
 * A service nobody performs can never be booked, and nothing in the app could
 * say who performs one (#194). A new service now goes to every active stylist
 * who takes online bookings — for a one-person salon, the owner.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: jest.fn((run: (tx: unknown) => unknown) =>
      run(jest.requireMock('@/lib/prisma').prisma)
    ),
    businessUser: { findFirst: jest.fn() },
    service: { create: jest.fn(), findUniqueOrThrow: jest.fn() },
    staff: { findMany: jest.fn() },
    staffService: { createMany: jest.fn() },
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const post = (body: unknown) =>
  POST(
    new NextRequest('http://localhost/api/services', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

describe('POST /api/services — who performs it', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    asMock(auth).mockResolvedValue({ user: { id: 'owner' } });
    asMock(prisma.businessUser.findFirst).mockResolvedValue({ role: 'OWNER' });
    asMock(prisma.service.create).mockResolvedValue({ id: 'cut' });
    asMock(prisma.service.findUniqueOrThrow).mockResolvedValue({ id: 'cut' });
    asMock(prisma.staff.findMany).mockResolvedValue([
      { id: 'sarah' },
      { id: 'mike' },
    ]);
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('goes to every active stylist in this salon who takes online bookings', async () => {
    const response = await post({
      businessId: 'salon',
      name: 'Cut',
      price: 40,
      duration: 45,
    });

    expect(response.status).toBe(201);
    expect(asMock(prisma.staff.findMany).mock.calls[0][0].where).toEqual({
      businessId: 'salon',
      isActive: true,
      acceptsOnlineBookings: true,
    });
    expect(
      asMock(prisma.staffService.createMany).mock.calls[0][0].data
    ).toEqual([
      { staffId: 'sarah', serviceId: 'cut' },
      { staffId: 'mike', serviceId: 'cut' },
    ]);
  });
});
