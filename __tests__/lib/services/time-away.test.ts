import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import {
  closedDates,
  closedDatesSchema,
  removeClosedDates,
  saveClosedDates,
} from '@/lib/services/closed-dates';
import {
  awayAsSeenBy,
  removeTimeAway,
  saveTimeAway,
  timeAwaySchema,
} from '@/lib/services/time-away';
import type { Away } from '@/lib/services/working-day';

/**
 * Who may enter time away and closed dates, and what is listed before they
 * are saved (#270). The salon is in Winnipeg; now is noon there on Wednesday
 * 9 December.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    business: { findUniqueOrThrow: jest.fn() },
    staff: { findFirst: jest.fn() },
    appointmentPart: { findMany: jest.fn() },
    timeAway: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    businessHoliday: {
      findMany: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    $transaction: jest.fn(),
  },
}));

const NOW = new Date('2026-12-09T18:00:00Z');
const date = (day: string) => new Date(`${day}T00:00:00.000Z`);
const owner = { role: 'OWNER', userId: 'olive' };
const ana = { role: 'STAFF', userId: 'ana' };

const off = {
  kind: 'DAY_OFF' as const,
  startDate: '2026-12-10',
  endDate: '2026-12-10' as string | null,
  weekdays: [] as number[],
  startTime: null as string | null,
  endTime: null as string | null,
  note: '',
};
const block = {
  ...off,
  kind: 'BLOCKED' as const,
  startTime: '12:00',
  endTime: '13:00',
};
const save = (away: object, viewer = owner, id?: string) =>
  saveTimeAway('salon', 'chair', viewer, timeAwaySchema.parse(away), id, NOW);

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.business.findUniqueOrThrow).mockResolvedValue({
    timezone: 'America/Winnipeg',
  });
  asMock(prisma.staff.findFirst).mockResolvedValue({
    userId: 'ana',
    displayName: 'Ana',
    business: { timezone: 'America/Winnipeg' },
  });
  asMock(prisma.appointmentPart.findMany).mockResolvedValue([]);
  asMock(prisma.timeAway.create).mockResolvedValue({ id: 'new' });
});

describe('who may enter it', () => {
  it('lets an owner give a day off, scoped to the salon', async () => {
    await save(off);
    expect(asMock(prisma.staff.findFirst).mock.calls[0][0].where).toEqual({
      id: 'chair',
      businessId: 'salon',
    });
    expect(asMock(prisma.timeAway.create).mock.calls[0][0].data).toEqual({
      ...off,
      note: null,
      startDate: date('2026-12-10'),
      endDate: date('2026-12-10'),
      businessId: 'salon',
      staffId: 'chair',
      createdById: 'olive',
    });
  });

  it('lets a stylist block hours of their own day, and no more', async () => {
    await save(block, ana);
    expect(prisma.timeAway.create).toHaveBeenCalledTimes(1);
    await expect(save(off, ana)).rejects.toMatchObject({ status: 403 });
    await expect(
      save(block, { role: 'STAFF', userId: 'ben' })
    ).rejects.toMatchObject({ status: 403 });
    expect(prisma.timeAway.create).toHaveBeenCalledTimes(1);
  });

  it('keeps a stylist from turning their day off into an hour', async () => {
    asMock(prisma.timeAway.findFirst).mockResolvedValue({
      id: 'off',
      ...off,
      startDate: date('2026-12-10'),
      endDate: date('2026-12-10'),
    });
    await expect(save(block, ana, 'off')).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      removeTimeAway('salon', 'chair', ana, 'off', NOW)
    ).rejects.toMatchObject({ status: 403 });
    expect(prisma.timeAway.update).not.toHaveBeenCalled();
    expect(prisma.timeAway.delete).not.toHaveBeenCalled();
  });
});

describe('what is booked then', () => {
  /** 12:30 to 13:30 in Winnipeg on the 10th. */
  const visit = {
    startTime: new Date('2026-12-10T17:30:00Z'),
    endTime: new Date('2026-12-10T18:30:00Z'),
    staff: { displayName: 'Ana' },
    appointment: {
      id: 'v1',
      clientName: 'Rosa',
      client: null,
      services: [{ serviceName: 'Cut' }],
    },
  };

  it('is listed before anything is saved, then stays booked', async () => {
    asMock(prisma.appointmentPart.findMany).mockResolvedValue([visit]);
    const refused = await save(block).catch(error => error);
    expect(refused).toMatchObject({ status: 409 });
    expect(refused.visits).toEqual([
      expect.objectContaining({ id: 'v1', clientName: 'Rosa', start: 750 }),
    ]);
    expect(prisma.timeAway.create).not.toHaveBeenCalled();

    await save({ ...block, seen: ['v1'] });
    expect(prisma.timeAway.create).toHaveBeenCalledTimes(1);
  });

  it('is left alone when it only touches the time', async () => {
    asMock(prisma.appointmentPart.findMany).mockResolvedValue([visit]);
    await save({ ...block, endTime: '12:30' });
    expect(prisma.timeAway.create).toHaveBeenCalledTimes(1);
  });

  it('is listed before a date is closed', async () => {
    asMock(prisma.appointmentPart.findMany).mockResolvedValue([visit]);
    const closing = {
      from: '2026-12-10',
      until: '2026-12-11',
      name: 'Holiday',
      hours: null,
    };
    await expect(
      saveClosedDates('salon', closedDatesSchema.parse(closing), NOW)
    ).rejects.toMatchObject({ status: 409 });
    expect(prisma.$transaction).not.toHaveBeenCalled();

    await saveClosedDates(
      'salon',
      closedDatesSchema.parse({ ...closing, seen: ['v1'] }),
      NOW
    );
    expect(
      asMock(prisma.businessHoliday.createMany).mock.calls[0][0].data
    ).toEqual([
      expect.objectContaining({ date: date('2026-12-10'), isClosed: true }),
      expect.objectContaining({ date: date('2026-12-11'), isClosed: true }),
    ]);
  });
});

describe('taking it away again', () => {
  const lunch = {
    id: 'lunch',
    kind: 'BREAK',
    note: null,
    endDate: null,
    weekdays: [3],
    startTime: '12:00',
    endTime: '12:30',
  };

  it('ends one that has begun, so past days keep it', async () => {
    asMock(prisma.timeAway.findFirst).mockResolvedValue({
      ...lunch,
      startDate: date('2026-11-01'),
    });
    await removeTimeAway('salon', 'chair', ana, 'lunch', NOW);
    expect(prisma.timeAway.delete).not.toHaveBeenCalled();
    expect(prisma.timeAway.update).toHaveBeenCalledWith({
      where: { id: 'lunch' },
      data: { endDate: date('2026-12-08') },
    });
  });

  it('removes one that hasn’t', async () => {
    asMock(prisma.timeAway.findFirst).mockResolvedValue({
      ...lunch,
      startDate: date('2026-12-09'),
    });
    await removeTimeAway('salon', 'chair', owner, 'lunch', NOW);
    expect(prisma.timeAway.delete).toHaveBeenCalledTimes(1);
  });

  it('opens closed dates again from today on, never before', async () => {
    await removeClosedDates(
      'salon',
      { from: '2026-12-01', until: '2026-12-12' },
      NOW
    );
    expect(prisma.businessHoliday.deleteMany).toHaveBeenCalledWith({
      where: {
        businessId: 'salon',
        date: { gte: date('2026-12-09'), lte: date('2026-12-12') },
      },
    });
  });
});

it('refuses what makes no sense', () => {
  const refused = (away: object) => timeAwaySchema.safeParse(away).success;
  expect(refused({ ...block, endTime: '12:00' })).toBe(false);
  expect(refused({ ...block, endTime: null })).toBe(false);
  expect(refused({ ...off, endDate: '2026-12-09' })).toBe(false);
  expect(refused({ ...block, endDate: null })).toBe(false);
  expect(refused({ ...off, startDate: '2026-02-30' })).toBe(false);
  expect(refused({ ...block, endDate: null, weekdays: [1] })).toBe(true);
});

it('keeps why someone is away between them and the owner', () => {
  const sick: Away = {
    id: 's',
    staffId: 'chair',
    kind: 'SICK',
    note: 'Flu',
    allDay: true,
    start: 540,
    end: 1020,
  };
  expect(awayAsSeenBy([sick], 'STAFF', 'other')[0]).toMatchObject({
    kind: null,
    note: null,
    mine: false,
  });
  expect(awayAsSeenBy([sick], 'STAFF', 'chair')[0]).toMatchObject({
    kind: 'SICK',
    note: 'Flu',
    mine: false,
  });
  expect(awayAsSeenBy([sick], 'MANAGER', null)[0]).toMatchObject({
    kind: 'SICK',
    mine: true,
  });
});

it('shows days in a row with the same name and hours as one', async () => {
  const row = (day: string, name: string | null, open: string | null) => ({
    date: date(day),
    name,
    isClosed: !open,
    openTime: open,
    closeTime: open && '15:00',
  });
  asMock(prisma.businessHoliday.findMany).mockResolvedValue([
    row('2026-12-24', null, '10:00'),
    row('2026-12-25', 'Christmas', null),
    row('2026-12-26', 'Christmas', null),
    row('2026-12-28', 'Christmas', null),
  ]);
  expect(await closedDates('salon', '2026-12-09')).toEqual([
    {
      from: '2026-12-24',
      until: '2026-12-24',
      name: null,
      hours: { open: '10:00', close: '15:00' },
    },
    { from: '2026-12-25', until: '2026-12-26', name: 'Christmas', hours: null },
    { from: '2026-12-28', until: '2026-12-28', name: 'Christmas', hours: null },
  ]);
});
