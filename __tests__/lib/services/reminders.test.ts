/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { emailService } from '@/lib/email/email-service';
import { canSendEmail } from '@/lib/email/provider';
import { prisma } from '@/lib/prisma';
import { countAsReminded, sendDueReminders } from '@/lib/services/reminders';

/** Reminders (#195): who is due, at an hour they'd thank you for, and once. */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    appointment: {
      findMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
  },
}));
jest.mock('@/lib/email/provider', () => ({ canSendEmail: jest.fn() }));
jest.mock('@/lib/email/email-service', () => ({
  emailService: { sendReminder: jest.fn() },
}));

// 10 AM in Winnipeg, and a visit at 9 AM the day after.
const NOW = new Date('2026-12-07T15:00:00Z');
const TOMORROW = new Date('2026-12-08T14:00:00Z');
const LAST_WEEK = new Date('2026-12-01T12:00:00Z');

const due = (over: object = {}, timezone = 'America/Winnipeg') => ({
  id: 'visit',
  startTime: TOMORROW,
  createdAt: LAST_WEEK,
  business: { timezone },
  ...over,
});

const full = {
  id: 'visit',
  businessId: 'salon',
  staffId: 'mike',
  startTime: TOMORROW,
  endTime: new Date('2026-12-08T14:45:00Z'),
  totalPrice: '45.00',
  clientName: null,
  clientEmail: null,
  clientPhone: null,
  notes: null,
  client: {
    id: 'ada',
    firstName: 'Ada',
    lastName: 'Client',
    email: 'ada@example.com',
    phone: null,
  },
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

beforeEach(() => {
  jest.clearAllMocks();
  process.env.NEXTAUTH_SECRET = 'a-secret-for-this-test';
  process.env.NEXT_PUBLIC_APP_URL = 'https://salon.test';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  asMock(canSendEmail).mockReturnValue(true);
  asMock(prisma.appointment.findMany).mockResolvedValue([due()]);
  asMock(prisma.appointment.updateMany).mockResolvedValue({ count: 1 });
  asMock(prisma.appointment.findUniqueOrThrow).mockResolvedValue(full);
  asMock(emailService.sendReminder).mockResolvedValue({ success: true });
});

it('emails a visit in the next day, with the way to stop', async () => {
  expect(await sendDueReminders(NOW)).toEqual({ sent: 1, failed: 0 });

  const [email, unsubscribe] = asMock(emailService.sendReminder).mock.calls[0];
  expect(email.customerEmail).toBe('ada@example.com');
  expect(email.choices).toMatch(
    /^https:\/\/salon\.test\/booking\/emails\/ada\./
  );
  expect(unsubscribe).toMatch(
    /^https:\/\/salon\.test\/api\/public\/emails\/ada\./
  );
});

it('asks only for visits still coming, to clients who want to hear', async () => {
  await sendDueReminders(NOW);
  expect(asMock(prisma.appointment.findMany).mock.calls[0][0].where).toEqual(
    expect.objectContaining({
      status: { in: ['SCHEDULED', 'CONFIRMED'] },
      checkedInAt: null,
      reminderSentAt: null,
      startTime: { gt: NOW, lte: new Date('2026-12-08T15:00:00Z') },
      client: { emailReminders: true },
      business: {
        isActive: true,
        OR: [
          { publicBookingConfig: null },
          { publicBookingConfig: { sendReminderEmail: true } },
        ],
      },
    })
  );
});

it.each([
  [
    'was booked less than a day ahead',
    due({ createdAt: new Date('2026-12-07T14:30:00Z') }),
  ],
  // 10 AM in Winnipeg is 5 AM in Honolulu and midnight in Tokyo.
  ['is at a salon where it is not yet 8 AM', due({}, 'Pacific/Honolulu')],
  ['is at a salon where it is past 9 PM', due({}, 'Asia/Tokyo')],
])('leaves a visit that %s', async (_, visit) => {
  asMock(prisma.appointment.findMany).mockResolvedValue([visit]);
  expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 0 });
  expect(prisma.appointment.updateMany).not.toHaveBeenCalled();
});

it('sends nothing when another server has claimed it', async () => {
  asMock(prisma.appointment.updateMany).mockResolvedValue({ count: 0 });
  expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 0 });
  expect(emailService.sendReminder).not.toHaveBeenCalled();
});

it('claims the time it found, not one the visit has moved to since', async () => {
  await sendDueReminders(NOW);
  expect(asMock(prisma.appointment.updateMany).mock.calls[0][0]).toEqual({
    where: expect.objectContaining({
      id: 'visit',
      startTime: TOMORROW,
      reminderSentAt: null,
    }),
    data: { reminderSentAt: NOW, reminderTries: { increment: 1 } },
  });
});

it.each([
  ['is refused', () => Promise.resolve({ success: false, error: 'No' })],
  ['throws', () => Promise.reject(new Error('Down'))],
])('gives the visit back when the email %s', async (_, answer) => {
  asMock(emailService.sendReminder).mockImplementation(answer);
  expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 1 });
  expect(prisma.appointment.updateMany).toHaveBeenLastCalledWith({
    where: { id: 'visit', reminderSentAt: NOW },
    data: { reminderSentAt: null },
  });
});

it('uses up no tries on a server that can’t send', async () => {
  asMock(canSendEmail).mockReturnValue(false);
  expect(await sendDueReminders(NOW)).toEqual({ sent: 0, failed: 0 });
  expect(prisma.appointment.findMany).not.toHaveBeenCalled();
});

it('counts an email about a move as the reminder, only within a day', async () => {
  await countAsReminded({ id: 'visit', startTime: TOMORROW }, NOW);
  expect(prisma.appointment.update).toHaveBeenCalledWith({
    where: { id: 'visit' },
    data: { reminderSentAt: NOW },
  });
  asMock(prisma.appointment.update).mockClear();
  await countAsReminded(
    { id: 'visit', startTime: new Date('2026-12-09T15:00:00Z') },
    NOW
  );
  expect(prisma.appointment.update).not.toHaveBeenCalled();
});
