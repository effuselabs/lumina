/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { POST } from '@/app/api/business/route';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { NextRequest } from 'next/server';

/**
 * A salon that finished onboarding had nobody a client could book (#194).
 *
 * Staff arrived only by an invitation whose email was never sent, and nothing
 * set a stylist's hours, so a new salon's booking page could never offer a
 * time. Most first salons are one person: onboarding now asks whether the
 * owner takes appointments, and if so makes them bookable on the salon's
 * hours.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: jest.fn((run: (tx: unknown) => unknown) =>
      run(jest.requireMock('@/lib/prisma').prisma)
    ),
    business: { findUnique: jest.fn(), create: jest.fn() },
    businessUser: { create: jest.fn() },
    businessHours: { createMany: jest.fn() },
    publicBookingConfig: { create: jest.fn() },
    user: { findUnique: jest.fn() },
    staff: { findUnique: jest.fn(), create: jest.fn() },
    staffAvailability: { createMany: jest.fn() },
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const week = {
  monday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
  tuesday: { isOpen: true, openTime: '10:00', closeTime: '19:30' },
  sunday: { isOpen: false, openTime: '', closeTime: '' },
};

const post = (body: unknown) =>
  POST(
    new NextRequest('http://localhost/api/business', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

describe('POST /api/business — the owner takes bookings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    asMock(auth).mockResolvedValue({ user: { id: 'owner' } });
    asMock(prisma.business.findUnique).mockResolvedValue(null);
    asMock(prisma.business.create).mockResolvedValue({ id: 'salon' });
    asMock(prisma.user.findUnique).mockResolvedValue({
      name: 'Sarah Jane Doe',
      email: 'sarah@salon.test',
    });
    asMock(prisma.staff.findUnique).mockResolvedValue(null);
    asMock(prisma.staff.create).mockResolvedValue({ id: 'stylist' });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('makes the owner a bookable stylist by default', async () => {
    const response = await post({ name: 'Studio Nine', operatingHours: week });

    expect(response.status).toBe(201);
    expect(asMock(prisma.staff.create).mock.calls[0][0].data).toMatchObject({
      businessId: 'salon',
      userId: 'owner',
      firstName: 'Sarah',
      lastName: 'Jane Doe',
      displayName: 'Sarah',
      isActive: true,
      acceptsOnlineBookings: true,
    });
  });

  it('works the salon’s open hours, and only those', async () => {
    await post({ name: 'Studio Nine', operatingHours: week });

    const { data } = asMock(prisma.staffAvailability.createMany).mock
      .calls[0][0];
    expect(data).toEqual([
      {
        staffId: 'stylist',
        businessId: 'salon',
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '18:00',
      },
      {
        staffId: 'stylist',
        businessId: 'salon',
        dayOfWeek: 2,
        startTime: '10:00',
        endTime: '19:30',
      },
    ]);
  });

  it('does not make an owner who only runs the salon bookable', async () => {
    await post({
      name: 'Studio Nine',
      operatingHours: week,
      ownerTakesAppointments: false,
    });

    expect(prisma.staff.create).not.toHaveBeenCalled();
    expect(prisma.staffAvailability.createMany).not.toHaveBeenCalled();
    expect(prisma.business.create).toHaveBeenCalledTimes(1);
  });

  it('does not try to store the question on the business', async () => {
    await post({ name: 'Studio Nine', ownerTakesAppointments: true });

    expect(
      asMock(prisma.business.create).mock.calls[0][0].data
    ).not.toHaveProperty('ownerTakesAppointments');
  });

  it('refuses rather than half-creating when the owner already works at another salon', async () => {
    // Staff.userId is unique: one person, one stylist profile.
    asMock(prisma.staff.findUnique).mockResolvedValue({ id: 'elsewhere' });

    const response = await post({ name: 'Studio Nine' });

    expect(response.status).toBe(409);
    expect(prisma.business.create).not.toHaveBeenCalled();
  });
});
