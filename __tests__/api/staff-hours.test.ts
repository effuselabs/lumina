/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { PUT } from '@/app/api/businesses/[businessId]/staff/[staffId]/hours/route';
import { prisma } from '@/lib/prisma';
import { staffWeek } from '@/lib/services/staff-hours';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { NextRequest } from 'next/server';

/**
 * A stylist's own week (#232): who may change it, what is refused, and that
 * it lands in the `StaffAvailability` rows availability reads, leaving dated
 * schedules alone.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    $transaction: jest.fn((work: Promise<unknown>[]) => Promise.all(work)),
    businessUser: { findUnique: jest.fn() },
    staff: { findFirst: jest.fn() },
    staffAvailability: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const STYLIST = 'clstylistaaaaaaaaaaaaaaaa';
const url = `http://localhost/api/businesses/${SALON}/staff/${STYLIST}/hours`;

function signedInAs(role: string | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'person' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
}

const open = { isOpen: true, openTime: '09:00', closeTime: '17:00' };
const closed = { isOpen: false };
const week = {
  sunday: closed,
  monday: closed,
  tuesday: open,
  wednesday: open,
  thursday: { isOpen: true, openTime: '12:00', closeTime: '20:00' },
  friday: open,
  saturday: closed,
};

const put = (body: unknown, staffId = STYLIST) =>
  PUT(new NextRequest(url, { method: 'PUT', body: JSON.stringify(body) }), {
    params: Promise.resolve({ businessId: SALON, staffId }),
  });

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.staff.findFirst).mockResolvedValue({ id: STYLIST });
});

describe('who may change a stylist’s hours', () => {
  it.each(['STAFF', 'RECEPTIONIST'])('refuses a %s', async role => {
    signedInAs(role);
    expect((await put(week)).status).toBe(403);
    expect(prisma.staffAvailability.deleteMany).not.toHaveBeenCalled();
  });

  it('refuses someone from another salon', async () => {
    signedInAs(null);
    expect((await put(week)).status).toBe(403);
  });

  it('refuses a stylist who isn’t this salon’s', async () => {
    signedInAs('OWNER');
    asMock(prisma.staff.findFirst).mockResolvedValue(null);
    expect((await put(week, 'clotherstylistaaaaaaaaaa')).status).toBe(404);
    expect(prisma.staff.findFirst).toHaveBeenCalledWith({
      where: { id: 'clotherstylistaaaaaaaaaa', businessId: SALON },
      select: { id: true },
    });
    expect(prisma.staffAvailability.deleteMany).not.toHaveBeenCalled();
  });
});

describe('what is refused', () => {
  beforeEach(() => signedInAs('MANAGER'));

  it('refuses a week with a day left out', async () => {
    const { saturday: _left, ...short } = week;
    const response = await put(short);
    expect(response.status).toBe(400);
  });

  it('refuses a day that ends before it starts, and names the day', async () => {
    const response = await put({
      ...week,
      friday: { isOpen: true, openTime: '17:00', closeTime: '09:00' },
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error.day).toBe('friday');
  });
});

describe('where it lands', () => {
  it('replaces the standing week with one row per working day', async () => {
    signedInAs('OWNER');
    expect((await put(week)).status).toBe(200);
    expect(prisma.staffAvailability.deleteMany).toHaveBeenCalledWith({
      where: {
        businessId: SALON,
        staffId: STYLIST,
        isRecurring: true,
        effectiveDate: null,
        expiryDate: null,
      },
    });
    expect(prisma.staffAvailability.createMany).toHaveBeenCalledWith({
      data: [2, 3, 4, 5].map(dayOfWeek => ({
        staffId: STYLIST,
        businessId: SALON,
        dayOfWeek,
        startTime: dayOfWeek === 4 ? '12:00' : '09:00',
        endTime: dayOfWeek === 4 ? '20:00' : '17:00',
        isRecurring: true,
      })),
    });
  });
});

describe('staffWeek', () => {
  it('reads each day as one window, and a day with none as off', async () => {
    asMock(prisma.staffAvailability.findMany).mockResolvedValue([
      { dayOfWeek: 2, startTime: '09:00', endTime: '17:00' },
      { dayOfWeek: 6, startTime: '13:00', endTime: '18:00' },
      { dayOfWeek: 6, startTime: '09:00', endTime: '12:00' },
    ]);
    const read = await staffWeek(SALON, STYLIST);
    expect(read.tuesday).toEqual(open);
    expect(read.saturday).toEqual({
      isOpen: true,
      openTime: '09:00',
      closeTime: '18:00',
    });
    expect(read.sunday).toEqual(closed);
    expect(prisma.staffAvailability.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          businessId: SALON,
          staffId: STYLIST,
          isRecurring: true,
          effectiveDate: null,
          expiryDate: null,
        },
      })
    );
  });
});
