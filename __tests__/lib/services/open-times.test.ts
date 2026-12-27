import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import {
  nextTimes,
  openTimes,
  timesNear,
  timesToMove,
} from '@/lib/services/open-times';
import { workingDay } from '@/lib/services/working-day';

/**
 * The times a visit can start (#303), as instants on the salon's clock: Los
 * Angeles, eight hours behind UTC in December, wherever the server is.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    business: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn() },
    service: { findMany: jest.fn() },
    staff: { findMany: jest.fn() },
    appointmentPart: { findMany: jest.fn() },
  },
}));
jest.mock('@/lib/services/working-day', () => ({ workingDay: jest.fn() }));

const NINE = 540;
const wanted = {
  businessId: 'salon',
  serviceIds: ['cut'],
  now: new Date('2026-12-01T00:00:00Z'),
};
const day = { ...wanted, date: '2026-12-09' };
const at = (times: { startTime: Date; staffId: string }[]) =>
  times.map(({ startTime, staffId }) => [
    startTime.toISOString().slice(0, 16),
    staffId,
  ]);

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.business.findUnique).mockResolvedValue({
    timezone: 'America/Los_Angeles',
    bookingEnabled: true,
    onlineBooking: true,
    publicBookingConfig: { minimumNoticeHours: 2 },
  });
  asMock(prisma.service.findMany).mockResolvedValue([
    { id: 'cut', name: 'Cut', duration: 30, price: '45.00' },
  ]);
  asMock(prisma.staff.findMany).mockResolvedValue([
    { id: 'ana', displayName: 'Ana', services: [] },
    { id: 'ben', displayName: 'Ben', services: [] },
  ]);
  asMock(prisma.appointmentPart.findMany).mockResolvedValue([]);
  asMock(workingDay).mockResolvedValue({
    salon: { start: NINE, end: 1020 },
    stylists: new Map([
      ['ana', [{ start: NINE, end: NINE + 45 }]],
      ['ben', [{ start: NINE + 15, end: NINE + 60 }]],
    ]),
  });
});

it('offers each time once, with the first stylist free then', async () => {
  expect(at(await openTimes(day))).toEqual([
    ['2026-12-09T17:00', 'ana'],
    ['2026-12-09T17:15', 'ana'],
    ['2026-12-09T17:30', 'ben'],
  ]);
});

it('prices each time as its stylist charges, their own price first (#222)', async () => {
  asMock(prisma.staff.findMany).mockResolvedValue([
    { id: 'ana', displayName: 'Ana', services: [] },
    {
      id: 'ben',
      displayName: 'Ben',
      services: [{ serviceId: 'cut', customPrice: '62.50' }],
    },
  ]);
  const times = await openTimes(day);
  expect(times.map(time => [time.staffId, time.totalPrice])).toEqual([
    ['ana', 45],
    ['ana', 45],
    ['ben', 62.5],
  ]);
  expect(times[2].services[0].price).toBe(62.5);
});

it('leaves out what is booked, for the stylist who has it', async () => {
  asMock(prisma.appointmentPart.findMany).mockResolvedValue([
    {
      staffId: 'ana',
      startTime: new Date('2026-12-09T17:30:00Z'),
      endTime: new Date('2026-12-09T18:00:00Z'),
    },
  ]);
  // Ends as the booked one starts, so 9:00 stays; 9:15 is Ben's now.
  expect(at(await openTimes(day))).toEqual([
    ['2026-12-09T17:00', 'ana'],
    ['2026-12-09T17:15', 'ben'],
    ['2026-12-09T17:30', 'ben'],
  ]);
});

it('keeps the salon’s notice online, and only the quarter hour at the desk', async () => {
  const now = new Date('2026-12-09T15:20:00Z'); // 7:20 there
  expect(at(await openTimes({ ...day, now }))).toEqual([
    ['2026-12-09T17:30', 'ben'],
  ]);
  expect(await openTimes({ ...day, now, rules: 'desk' })).toHaveLength(3);
});

it('asks for services and stylists offered online only online', async () => {
  await openTimes(day);
  await openTimes({ ...day, rules: 'desk' });
  const asked = (read: unknown) =>
    asMock(read as jest.Mock).mock.calls.map(([{ where }]) => where);
  expect(asked(prisma.service.findMany).map(w => 'isOnline' in w)).toEqual([
    true,
    false,
  ]);
  expect(
    asked(prisma.staff.findMany).map(w => 'acceptsOnlineBookings' in w)
  ).toEqual([true, false]);
  for (const where of asked(prisma.staff.findMany)) {
    expect(where.businessId).toBe('salon');
  }
});

it('refuses a service the salon doesn’t have, and a salon not booking online', async () => {
  await expect(
    openTimes({ ...day, serviceIds: ['cut', 'other'] })
  ).rejects.toThrow('can’t be booked');
  asMock(prisma.business.findUnique).mockResolvedValue({
    timezone: 'America/Los_Angeles',
    bookingEnabled: true,
    onlineBooking: false,
    publicBookingConfig: null,
  });
  await expect(openTimes(day)).rejects.toThrow('not enabled');
  await expect(openTimes({ ...day, rules: 'desk' })).resolves.toHaveLength(3);
});

it('looks no further than two weeks for another day', async () => {
  asMock(workingDay).mockResolvedValue({ salon: null, stylists: new Map() });
  await expect(nextTimes(day)).resolves.toEqual([]);
  expect(workingDay).toHaveBeenCalledTimes(14);
  expect(asMock(workingDay).mock.calls[0][1]).toBe('2026-12-10');
});

it('offers what is nearest a time that was just taken', async () => {
  const times = await timesNear({
    ...wanted,
    startTime: new Date('2026-12-09T17:30:00Z'),
  });
  expect(at(times).map(([time]) => time)).toEqual([
    '2026-12-09T17:30',
    '2026-12-09T17:15',
    '2026-12-09T17:00',
  ]);
});

describe('moving a visit (#84)', () => {
  const at9 = new Date('2026-12-09T17:00:00Z');
  const half = (start: Date) => new Date(start.getTime() + 30 * 60_000);
  const visit = {
    id: 'visit',
    businessId: 'salon',
    staffId: 'ben',
    startTime: at9,
    endTime: half(at9),
    parts: [{ staffId: 'ben', startTime: at9, endTime: half(at9) }],
  };
  const startsOf = (times: { startTime: Date }[]) =>
    times.map(({ startTime }) => startTime.toISOString().slice(11, 16));

  beforeEach(() => {
    asMock(prisma.business.findUniqueOrThrow).mockResolvedValue({
      timezone: 'America/Los_Angeles',
      publicBookingConfig: { minimumNoticeHours: 2 },
    });
  });

  it('offers its own stylist’s times, and doesn’t count itself as busy', async () => {
    expect(
      startsOf(await timesToMove(visit, '2026-12-09', wanted.now))
    ).toEqual(['17:15', '17:30']);
    expect(
      asMock(prisma.appointmentPart.findMany).mock.calls[0][0].where
    ).toMatchObject({ appointment: { id: { not: 'visit' } } });
  });

  it('leaves out the time it already has, and any too soon to book', async () => {
    const already = new Date('2026-12-09T17:15:00Z');
    const now = {
      ...visit,
      startTime: already,
      endTime: half(already),
      parts: [{ staffId: 'ben', startTime: already, endTime: half(already) }],
    };
    expect(startsOf(await timesToMove(now, '2026-12-09', wanted.now))).toEqual([
      '17:30',
    ]);
    const twoHoursBefore = new Date('2026-12-09T15:20:00Z');
    expect(
      startsOf(await timesToMove(visit, '2026-12-09', twoHoursBefore))
    ).toEqual(['17:30']);
  });

  it('needs everyone on the visit to be free', async () => {
    const both = {
      ...visit,
      parts: [
        ...visit.parts,
        { staffId: 'ana', startTime: at9, endTime: half(at9) },
      ],
    };
    // Ana finishes at 9:45, so only 9:15 suits them both.
    expect(startsOf(await timesToMove(both, '2026-12-09', wanted.now))).toEqual(
      ['17:15']
    );
  });
});
