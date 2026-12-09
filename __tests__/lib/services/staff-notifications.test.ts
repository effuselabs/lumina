import { prisma } from '@/lib/prisma';
import { listNotices, unreadNotices } from '@/lib/services/staff-notifications';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';

/**
 * A stylist's notifications (#104): the unread count for the bell, and each
 * notification's visit day on the salon's calendar, so it opens that day.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    business: { findUniqueOrThrow: jest.fn() },
    staff: { findFirst: jest.fn() },
    staffNotification: { findMany: jest.fn(), count: jest.fn() },
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.staff.findFirst).mockResolvedValue({ id: 'emma' });
  asMock(prisma.business.findUniqueOrThrow).mockResolvedValue({
    timezone: 'America/Los_Angeles',
  });
  asMock(prisma.staffNotification.count).mockResolvedValue(2);
});

it('counts the unread for a stylist, and gives no count to anyone else', async () => {
  expect(await unreadNotices('salon', 'user-1')).toBe(2);
  expect(prisma.staffNotification.count).toHaveBeenCalledWith({
    where: { businessId: 'salon', staffId: 'emma', isRead: false },
  });
  asMock(prisma.staff.findFirst).mockResolvedValue(null);
  expect(await unreadNotices('salon', 'user-2')).toBeNull();
});

it("dates each visit on the salon's calendar, not UTC's", async () => {
  asMock(prisma.staffNotification.findMany).mockResolvedValue([
    {
      id: 'n1',
      type: 'NEW_BOOKING',
      message: 'New appointment scheduled with Ana Silva',
      createdAt: new Date('2026-12-09T18:00:00Z'),
      isRead: false,
      // 5 PM on the 15th in Los Angeles is already the 16th in UTC.
      metadata: {
        dateTime: '2026-12-16T01:00:00.000Z',
        clientName: 'Ana Silva',
        services: ['Balayage', 'Blowout'],
      },
    },
    {
      id: 'n2',
      type: 'SYSTEM_ALERT',
      message: 'Written before visits were dated',
      createdAt: new Date('2026-12-01T18:00:00Z'),
      isRead: true,
      metadata: null,
    },
  ]);
  const list = await listNotices('salon', 'user-1');
  expect(list?.unread).toBe(2);
  expect(list?.notices.map(notice => notice.date)).toEqual([
    '2026-12-15',
    null,
  ]);
  expect(list?.notices[0].createdAt).toBe('2026-12-09T18:00:00.000Z');
});

it('says a booking the way the desk would, and anything else as written', async () => {
  asMock(prisma.staffNotification.findMany).mockResolvedValue([
    {
      id: 'n1',
      type: 'NEW_BOOKING',
      message: 'New appointment scheduled with Ana Silva',
      createdAt: new Date('2026-12-09T18:00:00Z'),
      isRead: false,
      metadata: {
        dateTime: '2026-12-16T01:00:00.000Z',
        clientName: 'Ana Silva',
        services: ['Balayage', 'Blowout'],
      },
    },
    {
      id: 'n2',
      type: 'SYSTEM_ALERT',
      message: 'Written before visits were dated',
      createdAt: new Date('2026-12-01T18:00:00Z'),
      isRead: true,
      metadata: null,
    },
  ]);
  const list = await listNotices('salon', 'user-1');
  expect(
    list?.notices.map(({ headline, detail }) => ({ headline, detail }))
  ).toEqual([
    {
      headline: 'Ana Silva booked',
      detail: 'Balayage, Blowout · Tue, Dec 15 at 5:00 PM',
    },
    { headline: 'Written before visits were dated', detail: null },
  ]);
});
