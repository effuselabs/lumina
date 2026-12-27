import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import { workingDay } from '@/lib/services/working-day';

/** When the salon is open and who works, on one day (#303, #270). */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    businessHours: { findUnique: jest.fn() },
    businessHoliday: { findUnique: jest.fn() },
    staff: { findMany: jest.fn() },
  },
}));

const DATE = '2026-12-24';
const column = new Date('2026-12-24T00:00:00.000Z');
const nineToFive = { start: 540, end: 1020 };

const away = (change: object) => ({
  id: 'away',
  kind: 'BREAK',
  note: null,
  startDate: new Date('2026-12-01T00:00:00.000Z'),
  endDate: null,
  weekdays: [4],
  startTime: '12:00',
  endTime: '12:30',
  ...change,
});
const ana = (timeAway: object[] = [], works = true) =>
  asMock(prisma.staff.findMany).mockResolvedValue([
    {
      id: 'ana',
      staffAvailability: works
        ? [{ startTime: '09:00', endTime: '17:00' }]
        : [],
      staffAvailabilityOverrides: [],
      timeAway,
    },
  ]);

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.businessHours.findUnique).mockResolvedValue({
    openTime: '09:00',
    closeTime: '17:00',
    isClosed: false,
  });
  asMock(prisma.businessHoliday.findUnique).mockResolvedValue(null);
  ana();
});

it('asks for the date itself, so a holiday never closes the day before', async () => {
  await workingDay('salon', DATE);
  expect(prisma.businessHoliday.findUnique).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { businessId_date: { businessId: 'salon', date: column } },
    })
  );
  const staff = asMock(prisma.staff.findMany).mock.calls[0][0];
  expect(staff.where).toEqual({ businessId: 'salon' });
  expect(staff.select.timeAway.where).toEqual({
    startDate: { lte: column },
    OR: [{ endDate: null }, { endDate: { gte: column } }],
  });
});

it('has nobody working on a closed date', async () => {
  asMock(prisma.businessHoliday.findUnique).mockResolvedValue({
    name: 'Christmas Eve',
    isClosed: true,
    openTime: null,
    closeTime: null,
  });
  const day = await workingDay('salon', DATE);
  expect(day.salon).toBeNull();
  expect(day.special).toEqual({ name: 'Christmas Eve' });
  expect(day.stylists.get('ana')).toEqual([]);
});

it('keeps stylists inside a date’s own hours', async () => {
  asMock(prisma.businessHoliday.findUnique).mockResolvedValue({
    name: null,
    isClosed: false,
    openTime: '10:00',
    closeTime: '14:00',
  });
  const day = await workingDay('salon', DATE);
  expect(day.stylists.get('ana')).toEqual([{ start: 600, end: 840 }]);
});

it('takes a break out of the day, and says what it was', async () => {
  ana([away({ note: 'Lunch' }), away({ id: 'other', weekdays: [5] })]);
  const day = await workingDay('salon', DATE);
  expect(day.stylists.get('ana')).toEqual([
    { start: 540, end: 720 },
    { start: 750, end: 1020 },
  ]);
  expect(day.away).toEqual([
    {
      id: 'away',
      staffId: 'ana',
      kind: 'BREAK',
      note: 'Lunch',
      allDay: false,
      start: 720,
      end: 750,
    },
  ]);
});

it('draws a day off over the hours they’d have worked', async () => {
  const off = away({
    kind: 'DAY_OFF',
    weekdays: [],
    startTime: null,
    endTime: null,
  });
  ana([off]);
  const day = await workingDay('salon', DATE);
  expect(day.stylists.get('ana')).toEqual([]);
  expect(day.away).toEqual([
    expect.objectContaining({ allDay: true, ...nineToFive }),
  ]);

  // Nothing to take out of a day they don't work.
  ana([off], false);
  expect((await workingDay('salon', DATE)).away).toEqual([]);
});
