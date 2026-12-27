/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import { claimSlot } from '@/lib/services/staff-schedule-lock';
import {
  type MoveRequest,
  VisitError,
  cancelVisit,
  checkIn,
  finishVisit,
  moveVisit,
  reinstateVisit,
  reopenVisit,
} from '@/lib/services/visit-actions';

/**
 * Moving a visit puts it into a slot, so it is held to what booking is: the
 * stylist's lock, their hours, the services they do, and not the past
 * (#160). Check-in keeps the first arrival.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    appointment: {
      findFirst: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    appointmentStatusHistory: { create: jest.fn(), findFirst: jest.fn() },
    appointmentPart: { deleteMany: jest.fn(), createMany: jest.fn() },
    appointmentService: { updateMany: jest.fn() },
    business: { findUniqueOrThrow: jest.fn() },
    businessHours: { findUnique: jest.fn() },
    businessHoliday: { count: jest.fn() },
    sale: { findFirst: jest.fn() },
    staff: { findFirst: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock('@/lib/services/availability-cache-invalidation', () => ({
  AvailabilityCacheInvalidation: { handleAppointmentEvent: jest.fn() },
}));
jest.mock('@/lib/services/staff-schedule-lock', () => ({
  ...jest.requireActual('@/lib/services/staff-schedule-lock'),
  claimSlot: jest.fn(),
}));

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const VISIT = 'clvisitaaaaaaaaaaaaaaaaaa';
const MIKE = 'clmikeaaaaaaaaaaaaaaaaaaa';
const EMMA = 'clemmaaaaaaaaaaaaaaaaaaaa';
const CUT = 'clcutaaaaaaaaaaaaaaaaaaaa';
// 9:07 in Regina (UTC−6 all year, unlike Winnipeg's recent change) on
// Tuesday, December 8.
const NOW = new Date('2026-12-08T15:07:00Z');

const visit = {
  id: VISIT,
  staffId: MIKE,
  clientId: 'clclient',
  startTime: new Date('2026-12-08T16:00:00Z'),
  endTime: new Date('2026-12-08T16:45:00Z'),
  status: 'SCHEDULED',
  checkedInAt: null,
  services: [{ serviceId: CUT }],
  parts: [
    {
      staffId: MIKE,
      startTime: new Date('2026-12-08T16:00:00Z'),
      endTime: new Date('2026-12-08T16:45:00Z'),
    },
  ],
};

function move(overrides: Partial<MoveRequest> = {}): MoveRequest {
  return {
    businessId: SALON,
    appointmentId: VISIT,
    staffId: EMMA,
    date: '2026-12-08',
    time: '13:00',
    anyTime: false,
    now: NOW,
    ...overrides,
  };
}

/** Emma: does cuts, works 9 to 17, on a salon open 9 to 18. */
function stylist(services = [{ serviceId: CUT }]) {
  return {
    displayName: 'Emma',
    services,
    staffAvailability: [{ startTime: '09:00', endTime: '17:00' }],
    staffAvailabilityOverrides: [],
    timeOffRequests: [],
  };
}

async function refusal(promise: Promise<unknown>): Promise<VisitError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof VisitError) return error;
    throw error;
  }
  throw new Error('Expected a refusal');
}

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.appointment.findFirst).mockResolvedValue(visit);
  asMock(prisma.business.findUniqueOrThrow).mockResolvedValue({
    timezone: 'America/Regina',
  });
  asMock(prisma.businessHours.findUnique).mockResolvedValue({
    openTime: '09:00',
    closeTime: '18:00',
    isClosed: false,
  });
  asMock(prisma.businessHoliday.count).mockResolvedValue(0);
  asMock(prisma.staff.findFirst).mockResolvedValue(stylist());
  asMock(claimSlot).mockResolvedValue(true);
  asMock(prisma.appointment.updateMany).mockResolvedValue({ count: 1 });
  asMock(prisma.$transaction).mockImplementation(async write => write(prisma));
});

describe('moving a visit', () => {
  it('moves it to another stylist and time on the salon’s clock, keeping its length', async () => {
    const { from, to } = await moveVisit(move());

    expect(from).toEqual({ staffId: MIKE, startTime: visit.startTime });
    // 13:00 in Regina is 19:00Z.
    expect(to.startTime).toEqual(new Date('2026-12-08T19:00:00Z'));
    expect(to.endTime).toEqual(new Date('2026-12-08T19:45:00Z'));
    expect(prisma.appointment.update).toHaveBeenCalledWith({
      where: { id: VISIT },
      data: { staffId: EMMA, startTime: to.startTime, endTime: to.endTime },
    });
  });

  it('claims the slot under the stylist’s lock, never clashing with itself', async () => {
    await moveVisit(move());
    expect(claimSlot).toHaveBeenCalledWith(prisma, {
      businessId: SALON,
      parts: [
        {
          staffId: EMMA,
          startTime: new Date('2026-12-08T19:00:00Z'),
          endTime: new Date('2026-12-08T19:45:00Z'),
        },
      ],
      excludeId: VISIT,
    });
  });

  it('moves every part with it, and leaves a second stylist’s with them (#277)', async () => {
    const at = (time: string) => new Date(`2026-12-08T${time}:00Z`);
    // Mike colours, it develops, Sam rinses.
    asMock(prisma.appointment.findFirst).mockResolvedValue({
      ...visit,
      parts: [
        { staffId: MIKE, startTime: at('16:00'), endTime: at('16:15') },
        { staffId: 'sam', startTime: at('16:35'), endTime: at('16:45') },
      ],
    });
    await moveVisit(move());
    const parts = [
      { staffId: EMMA, startTime: at('19:00'), endTime: at('19:15') },
      { staffId: 'sam', startTime: at('19:35'), endTime: at('19:45') },
    ];
    expect(asMock(claimSlot).mock.calls[0][1].parts).toEqual(parts);
    expect(prisma.appointmentPart.createMany).toHaveBeenCalledWith({
      data: parts.map(part => ({ appointmentId: VISIT, ...part })),
    });
  });

  it('refuses a slot someone else holds, and writes nothing', async () => {
    asMock(claimSlot).mockResolvedValue(false);
    const error = await refusal(moveVisit(move()));
    expect(error.type).toBe('SLOT_TAKEN');
    expect(error.status).toBe(409);
    expect(prisma.appointment.update).not.toHaveBeenCalled();
  });

  it('refuses a time outside the stylist’s hours, unless asked for any time', async () => {
    const late = move({ time: '16:30' }); // 16:30 + 45 min runs past 17:00
    expect((await refusal(moveVisit(late))).type).toBe('OUTSIDE_HOURS');
    await expect(moveVisit({ ...late, anyTime: true })).resolves.toBeDefined();
  });

  it('refuses a stylist who doesn’t do the service', async () => {
    asMock(prisma.staff.findFirst).mockResolvedValue(stylist([]));
    expect((await refusal(moveVisit(move()))).type).toBe('CANNOT_DO_SERVICE');
  });

  it('refuses a time that has passed, but allows the current quarter hour', async () => {
    const past = move({ time: '08:45', anyTime: true });
    expect((await refusal(moveVisit(past))).type).toBe('IN_THE_PAST');
    await expect(
      moveVisit(move({ time: '09:00', anyTime: true }))
    ).resolves.toBeDefined();
  });

  it('leaves a finished or cancelled visit where it is', async () => {
    for (const status of ['COMPLETED', 'CANCELLED', 'NO_SHOW']) {
      asMock(prisma.appointment.findFirst).mockResolvedValue({
        ...visit,
        status,
      });
      expect((await refusal(moveVisit(move()))).type).toBe('FINISHED');
    }
  });

  it('only finds the visit inside the caller’s salon', async () => {
    asMock(prisma.appointment.findFirst).mockResolvedValue(null);
    expect((await refusal(moveVisit(move()))).status).toBe(404);
    expect(asMock(prisma.appointment.findFirst).mock.calls[0][0].where).toEqual(
      { id: VISIT, businessId: SALON }
    );
  });
});

describe('checking in', () => {
  it('records the arrival', async () => {
    const { checkedInAt } = await checkIn(SALON, VISIT, NOW);
    expect(checkedInAt).toEqual(NOW);
    expect(prisma.appointment.update).toHaveBeenCalledWith({
      where: { id: VISIT },
      data: { checkedInAt: NOW },
    });
  });

  it('keeps the first arrival when it is done twice', async () => {
    const first = new Date('2026-12-08T15:01:00Z');
    asMock(prisma.appointment.findFirst).mockResolvedValue({
      ...visit,
      checkedInAt: first,
    });
    expect((await checkIn(SALON, VISIT, NOW)).checkedInAt).toEqual(first);
    expect(prisma.appointment.update).not.toHaveBeenCalled();
  });
});

describe('how a visit ended (#266)', () => {
  const HOST = 'cluserhostaaaaaaaaaaaaaaaa';
  const found = (change: object) =>
    asMock(prisma.appointment.findFirst).mockResolvedValue({
      ...visit,
      ...change,
    });
  const saved = () => asMock(prisma.appointment.updateMany).mock.calls[0][0];
  const history = () =>
    asMock(prisma.appointmentStatusHistory.create).mock.calls[0][0].data;

  it('marks it done, only from the status it was read with, and says who', async () => {
    await finishVisit(SALON, VISIT, HOST, 'COMPLETED', NOW);
    expect(saved()).toEqual({
      where: { id: VISIT, businessId: SALON, status: 'SCHEDULED' },
      data: {
        status: 'COMPLETED',
        completedAt: expect.any(Date),
        cancelledAt: null,
      },
    });
    expect(history()).toMatchObject({
      oldStatus: 'SCHEDULED',
      newStatus: 'COMPLETED',
      changedBy: HOST,
    });
    // Finishing gives time back; it takes none.
    expect(claimSlot).not.toHaveBeenCalled();
  });

  it('tells the second of two people at once, and writes no history', async () => {
    asMock(prisma.appointment.updateMany).mockResolvedValue({ count: 0 });
    const error = await refusal(
      finishVisit(SALON, VISIT, HOST, 'COMPLETED', NOW)
    );
    expect([error.type, error.status]).toEqual(['CHANGED', 409]);
    expect(prisma.appointmentStatusHistory.create).not.toHaveBeenCalled();
  });

  it('is done from the salon’s day it is on, and not before', async () => {
    // 11:30 PM on the 7th in Regina.
    const nightBefore = new Date('2026-12-08T05:30:00Z');
    const early = finishVisit(SALON, VISIT, HOST, 'COMPLETED', nightBefore);
    expect((await refusal(early)).type).toBe('NOT_YET');
  });

  it('is a no-show once it should have started, and never after a check-in', async () => {
    const noShow = (now: Date) =>
      finishVisit(SALON, VISIT, HOST, 'NO_SHOW', now);
    expect((await refusal(noShow(NOW))).type).toBe('NOT_YET');

    const late = new Date('2026-12-08T16:20:00Z');
    await noShow(late);
    expect(saved().data.status).toBe('NO_SHOW');

    found({ checkedInAt: NOW });
    expect((await refusal(noShow(late))).type).toBe('NOT_ALLOWED');
  });

  it('is not finished twice', async () => {
    found({ status: 'NO_SHOW' });
    const again = finishVisit(SALON, VISIT, HOST, 'COMPLETED', NOW);
    expect((await refusal(again)).type).toBe('FINISHED');
  });

  it('reopens to the status it had, claiming its time again', async () => {
    found({ status: 'COMPLETED' });
    asMock(prisma.appointmentStatusHistory.findFirst).mockResolvedValue({
      oldStatus: 'CONFIRMED',
    });
    expect(await reopenVisit(SALON, VISIT, HOST)).toEqual({
      status: 'CONFIRMED',
    });
    expect(claimSlot).toHaveBeenCalledWith(prisma, {
      businessId: SALON,
      parts: visit.parts,
      excludeId: VISIT,
    });
    expect(saved().data).toEqual({
      status: 'CONFIRMED',
      completedAt: null,
      cancelledAt: null,
    });
  });

  it('stays done once it is paid for, until the sale is voided', async () => {
    found({ status: 'COMPLETED' });
    asMock(prisma.sale.findFirst).mockResolvedValue({ number: 12 });
    const paid = await refusal(reopenVisit(SALON, VISIT, HOST));
    expect([paid.type, paid.userMessage]).toEqual([
      'NOT_ALLOWED',
      'This visit is paid. Void sale 12 first.',
    ]);
    asMock(prisma.sale.findFirst).mockResolvedValue(null);
  });

  it('cannot come back into time booked since', async () => {
    asMock(claimSlot).mockResolvedValue(false);
    found({ status: 'NO_SHOW' });
    asMock(prisma.appointmentStatusHistory.findFirst).mockResolvedValue(null);
    const undone = await refusal(reopenVisit(SALON, VISIT, HOST));
    expect([undone.type, undone.status]).toEqual(['SLOT_TAKEN', 409]);

    found({ status: 'CANCELLED' });
    const reinstated = await refusal(
      reinstateVisit(SALON, VISIT, HOST, 'SCHEDULED')
    );
    expect(reinstated.type).toBe('SLOT_TAKEN');
    expect(prisma.appointment.updateMany).not.toHaveBeenCalled();
  });

  it('cancels without taking a lock, and does not reopen an open visit', async () => {
    await cancelVisit(SALON, VISIT, HOST);
    expect(claimSlot).not.toHaveBeenCalled();
    expect(saved().data.status).toBe('CANCELLED');
    expect((await refusal(reopenVisit(SALON, VISIT, HOST))).type).toBe(
      'NOT_ALLOWED'
    );
  });
});
