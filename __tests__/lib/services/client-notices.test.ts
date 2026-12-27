/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { emailService } from '@/lib/email/email-service';
import { canSendEmail } from '@/lib/email/provider';
import { prisma } from '@/lib/prisma';
import { oweClientNotice, sendDueNotices } from '@/lib/services/client-notices';

/**
 * The desk moved or cancelled a visit (#226): the client hears once, where it
 * ended up, and nothing at all when it was undone.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    clientNotice: {
      upsert: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    appointment: { findUniqueOrThrow: jest.fn(), update: jest.fn() },
    staff: { findFirst: jest.fn() },
  },
}));
jest.mock('@/lib/email/provider', () => ({ canSendEmail: jest.fn() }));
jest.mock('@/lib/email/email-service', () => ({
  emailService: {
    sendAppointmentMoved: jest.fn(),
    sendAppointmentCancelled: jest.fn(),
    sendAppointmentRestored: jest.fn(),
  },
}));

// 10 AM in Winnipeg on Monday; the visit was at 9 AM on Friday.
const NOW = new Date('2026-12-07T15:00:00Z');
const FRIDAY = new Date('2026-12-11T14:00:00Z');
const NOON = new Date('2026-12-11T17:00:00Z');
const CLAIMED = new Date('2026-12-07T15:05:00Z');

const visit = {
  id: 'visit',
  businessId: 'salon',
  staffId: 'mike',
  startTime: FRIDAY,
  endTime: new Date(FRIDAY.getTime() + 45 * 60_000),
  status: 'SCHEDULED',
  checkedInAt: null,
  totalPrice: '45.00',
  clientName: null,
  clientEmail: 'ada@example.test',
  clientPhone: null,
  notes: null,
  client: null,
  staff: { displayName: 'Mike' },
  services: [{ serviceName: 'Cut' }],
  business: {
    name: 'Sunset',
    slug: 'sunset',
    timezone: 'America/Winnipeg',
    currency: 'CAD',
    publicBookingConfig: { changeNoticeHours: 24 },
  },
};

const told = { startTime: FRIDAY, staffId: 'mike' };
const owed = (over: object = {}) => ({
  appointmentId: 'visit',
  ...told,
  dueAt: NOW,
  tries: 0,
  ...over,
});

/** Send what is due, with the visit and what its client knows as given. */
async function due(now: object, knows: object = {}) {
  asMock(prisma.clientNotice.findMany).mockResolvedValue([owed(knows)]);
  asMock(prisma.appointment.findUniqueOrThrow).mockResolvedValue({
    ...visit,
    ...now,
  });
  return sendDueNotices(NOW);
}

const moved = asMock(emailService.sendAppointmentMoved);
const cancelled = asMock(emailService.sendAppointmentCancelled);
const restored = asMock(emailService.sendAppointmentRestored);
const nothingSent = () => {
  for (const send of [moved, cancelled, restored]) {
    expect(send).not.toHaveBeenCalled();
  }
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
  process.env.NEXTAUTH_SECRET = 'a-secret-for-this-test';
  process.env.NEXT_PUBLIC_APP_URL = 'https://salon.test';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  asMock(canSendEmail).mockReturnValue(true);
  asMock(prisma.clientNotice.updateMany).mockResolvedValue({ count: 1 });
  asMock(prisma.clientNotice.deleteMany).mockResolvedValue({ count: 1 });
  asMock(prisma.staff.findFirst).mockResolvedValue({ displayName: 'Emma' });
  for (const send of [moved, cancelled, restored]) {
    send.mockResolvedValue({ success: true });
  }
});
afterEach(() => jest.useRealTimers());

describe('owing one', () => {
  it('waits out the Undo, and keeps what the client was told first', async () => {
    await oweClientNotice('visit', told, true, NOW);
    const dueAt = new Date(NOW.getTime() + 60_000);
    expect(prisma.clientNotice.upsert).toHaveBeenCalledWith({
      where: { appointmentId: 'visit' },
      create: { appointmentId: 'visit', ...told, dueAt, tries: 0 },
      // A second move is another minute, from the same place.
      update: { dueAt, tries: 0 },
    });
  });

  it('is off when the desk has told them, whatever was owed before', async () => {
    await oweClientNotice('visit', told, false, NOW);
    expect(prisma.clientNotice.upsert).not.toHaveBeenCalled();
    expect(prisma.clientNotice.deleteMany).toHaveBeenCalledWith({
      where: { appointmentId: 'visit' },
    });
  });

  it('isn’t kept for the day email is set up', async () => {
    asMock(canSendEmail).mockReturnValue(false);
    await oweClientNotice('visit', told, true, NOW);
    expect(prisma.clientNotice.upsert).not.toHaveBeenCalled();
  });

  it('never fails the change it follows', async () => {
    asMock(prisma.clientNotice.upsert).mockRejectedValue(new Error('down'));
    await expect(
      oweClientNotice('visit', told, true, NOW)
    ).resolves.toBeUndefined();
  });
});

describe('when it is due', () => {
  it('says where it moved from and to, in the salon’s time', async () => {
    expect(
      await due({
        startTime: NOON,
        endTime: new Date(NOON.getTime() + 45 * 60_000),
      })
    ).toBe(1);
    const [email, previous] = moved.mock.calls[0];
    expect(email).toMatchObject({
      customerEmail: 'ada@example.test',
      appointmentTime: '12:00 PM – 12:45 PM CDT',
    });
    expect(previous).toEqual({
      appointmentDate: 'Friday, December 11, 2026',
      appointmentTime: '9:00 AM – 9:45 AM CDT',
      staffName: undefined,
    });
    expect(prisma.clientNotice.deleteMany).toHaveBeenCalledWith({
      where: { appointmentId: 'visit', dueAt: CLAIMED },
    });
  });

  it('names who it was with, when that changed', async () => {
    await due({}, { staffId: 'emma' });
    expect(moved.mock.calls[0][1].staffName).toBe('Emma');
  });

  it('sends nothing for a change that was undone', async () => {
    expect(await due({})).toBe(0);
    nothingSent();
    expect(prisma.clientNotice.deleteMany).toHaveBeenCalled();
  });

  it('says a cancelled visit is off at the time they knew', async () => {
    await due({
      status: 'CANCELLED',
      startTime: NOON,
      endTime: new Date(NOON.getTime() + 45 * 60_000),
    });
    expect(cancelled.mock.calls[0][0].appointmentTime).toBe(
      '9:00 AM – 9:45 AM CDT'
    );
    expect(moved).not.toHaveBeenCalled();
  });

  it('says it is back on, if they had heard it was off', async () => {
    await due({}, { startTime: null, staffId: null });
    expect(restored).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['has checked in', { checkedInAt: NOW, startTime: NOON }],
    ['has been', { status: 'COMPLETED', startTime: NOON }],
    ['was due before now', { startTime: new Date('2026-12-07T14:00:00Z') }],
    ['left no email', { clientEmail: null, startTime: NOON }],
  ])('sends nothing to someone who %s', async (_, now) => {
    expect(await due(now)).toBe(0);
    nothingSent();
  });

  it('leaves one that another server has', async () => {
    asMock(prisma.clientNotice.updateMany).mockResolvedValue({ count: 0 });
    expect(await due({ startTime: NOON })).toBe(0);
    nothingSent();
  });

  it('tries again when it didn’t go, five times at most', async () => {
    moved.mockResolvedValue({ success: false });
    await due({ startTime: NOON });
    expect(prisma.clientNotice.deleteMany).not.toHaveBeenCalled();
    await due({ startTime: NOON }, { tries: 4 });
    expect(prisma.clientNotice.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('remembers what it said, if the desk changed the visit meanwhile', async () => {
    asMock(prisma.clientNotice.deleteMany).mockResolvedValue({ count: 0 });
    await due({ startTime: NOON });
    expect(prisma.clientNotice.updateMany).toHaveBeenLastCalledWith({
      where: { appointmentId: 'visit' },
      data: { startTime: NOON, staffId: 'mike' },
    });
  });
});
