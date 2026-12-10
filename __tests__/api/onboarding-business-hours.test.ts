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
 * A salon that finished onboarding had no bookable times (#193).
 *
 * Onboarding sent its opening hours, and this route stored them only in the
 * legacy `Business.operatingHours` JSON. Availability reads the
 * `BusinessHours` table, which nothing wrote for a new business, so every day
 * read as closed. The seeded demo salon hid it: the seed writes the table.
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
    // The owner-as-stylist half is covered in
    // onboarding-owner-takes-bookings.test.ts.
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
  wednesday: { isOpen: false, openTime: '', closeTime: '' },
  thursday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
  friday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
  saturday: { isOpen: true, openTime: '09:00', closeTime: '17:00' },
  sunday: { isOpen: false, openTime: '', closeTime: '' },
};

const post = (body: unknown) =>
  POST(
    new NextRequest('http://localhost/api/business', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

describe('POST /api/business — opening hours', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    asMock(auth).mockResolvedValue({ user: { id: 'owner' } });
    asMock(prisma.business.findUnique).mockResolvedValue(null);
    asMock(prisma.business.create).mockResolvedValue({ id: 'salon' });
    asMock(prisma.user.findUnique).mockResolvedValue({
      name: 'Sarah',
      email: 'sarah@salon.test',
    });
    asMock(prisma.staff.findUnique).mockResolvedValue(null);
    asMock(prisma.staff.create).mockResolvedValue({ id: 'stylist' });
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('writes one BusinessHours row per weekday, where availability reads them', async () => {
    const response = await post({ name: 'Studio Nine', operatingHours: week });

    expect(response.status).toBe(201);
    const { data } = asMock(prisma.businessHours.createMany).mock.calls[0][0];
    expect(data).toEqual([
      {
        businessId: 'salon',
        dayOfWeek: 0,
        openTime: null,
        closeTime: null,
        isClosed: true,
      },
      {
        businessId: 'salon',
        dayOfWeek: 1,
        openTime: '09:00',
        closeTime: '18:00',
        isClosed: false,
      },
      {
        businessId: 'salon',
        dayOfWeek: 2,
        openTime: '10:00',
        closeTime: '19:30',
        isClosed: false,
      },
      {
        businessId: 'salon',
        dayOfWeek: 3,
        openTime: null,
        closeTime: null,
        isClosed: true,
      },
      {
        businessId: 'salon',
        dayOfWeek: 4,
        openTime: '09:00',
        closeTime: '18:00',
        isClosed: false,
      },
      {
        businessId: 'salon',
        dayOfWeek: 5,
        openTime: '09:00',
        closeTime: '18:00',
        isClosed: false,
      },
      {
        businessId: 'salon',
        dayOfWeek: 6,
        openTime: '09:00',
        closeTime: '17:00',
        isClosed: false,
      },
    ]);
  });

  it('creates the business, its owner and its hours together or not at all', async () => {
    await post({ name: 'Studio Nine', operatingHours: week });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('opens on the default week when onboarding sent no hours', async () => {
    await post({ name: 'Studio Nine' });

    const { data } = asMock(prisma.businessHours.createMany).mock.calls[0][0];
    expect(data).toHaveLength(7);
    expect(
      data.filter((day: { isClosed: boolean }) => !day.isClosed)
    ).toHaveLength(6);
  });

  it('treats a day onboarding left out as closed', async () => {
    await post({
      name: 'Studio Nine',
      operatingHours: { monday: week.monday },
    });

    const { data } = asMock(prisma.businessHours.createMany).mock.calls[0][0];
    expect(data.filter((day: { isClosed: boolean }) => !day.isClosed)).toEqual([
      expect.objectContaining({ dayOfWeek: 1 }),
    ]);
  });

  it('accepts a blank business email, as the form sends it', async () => {
    // Optional on the form, sent as ''. It failed the whole of onboarding,
    // at the last step, with "Invalid email format".
    const response = await post({ name: 'Studio Nine', email: '' });

    expect(response.status).toBe(201);
    expect(asMock(prisma.business.create).mock.calls[0][0].data.email).toBe(
      null
    );
  });

  it('opens the public booking page, unless the owner turned online booking off', async () => {
    // /book/[businessId] reads PublicBookingConfig, which only the seed ever
    // created, so every salon that signed up got a 404 there.
    await post({ name: 'Studio Nine' });
    await post({ name: 'Studio Ten', onlineBooking: false });

    const calls = asMock(prisma.publicBookingConfig.create).mock.calls;
    expect(calls.map(([args]) => args.data)).toEqual([
      { businessId: 'salon', isEnabled: true },
      { businessId: 'salon', isEnabled: false },
    ]);
  });

  it.each([
    [
      'closing before opening',
      { isOpen: true, openTime: '18:00', closeTime: '09:00' },
    ],
    [
      'an open day with no times',
      { isOpen: true, openTime: '', closeTime: '' },
    ],
    [
      'a time that is not HH:MM',
      { isOpen: true, openTime: '9am', closeTime: '18:00' },
    ],
  ])(
    'refuses %s rather than saving a day nobody can book',
    async (_, monday) => {
      const response = await post({
        name: 'Studio Nine',
        operatingHours: { ...week, monday },
      });

      expect(response.status).toBe(400);
      expect(prisma.business.create).not.toHaveBeenCalled();
    }
  );

  it('keeps the time zone and money the owner picked', async () => {
    const response = await post({
      name: 'Studio Nine',
      timezone: 'America/Winnipeg',
      currency: 'CAD',
    });

    expect(response.status).toBe(201);
    expect(asMock(prisma.business.create).mock.calls[0][0].data).toMatchObject({
      timezone: 'America/Winnipeg',
      currency: 'CAD',
    });
  });

  it.each([
    ['a time zone Intl does not know', { timezone: 'Mars/Olympus' }],
    ['a currency that is not a code', { currency: 'dollars' }],
  ])('refuses %s', async (_, field) => {
    const response = await post({ name: 'Studio Nine', ...field });

    expect(response.status).toBe(400);
    expect(prisma.business.create).not.toHaveBeenCalled();
  });
});
