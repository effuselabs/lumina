import { calculateBusinessRevenue } from '@/lib/financial/transaction-service';
import { prisma } from '@/lib/prisma';
import { calendarDay } from '@/lib/services/calendar-day';
import { todayView } from '@/lib/services/today';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';

/**
 * Today and My day (#161) on the server: whose day each person gets, and
 * that a stylist never receives the salon's takings unless the owner has
 * turned them on — not hidden on the screen, never sent.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    business: { findUniqueOrThrow: jest.fn() },
    staff: { findFirst: jest.fn() },
  },
}));
jest.mock('@/lib/financial/transaction-service', () => ({
  calculateBusinessRevenue: jest.fn(),
}));
jest.mock('@/lib/services/calendar-day', () => ({
  calendarDay: jest.fn(),
}));

const TZ = 'America/Regina';
// 11:10 in Regina (UTC−6 all year) on Wednesday 9 December.
const NOW = new Date('2026-12-09T17:10:00Z');

const visit = (id: string, staffId: string) => ({
  id,
  staffId,
  start: 14 * 60,
  end: 15 * 60,
  startTime: '',
  endTime: '',
  status: 'SCHEDULED',
  checkedInAt: null,
  client: {
    id: null,
    firstName: 'A',
    lastName: 'B',
    name: 'A B',
    phone: null,
    email: null,
  },
  services: [],
  totalPrice: 0,
  notes: null,
});

const DAY = {
  date: '2026-12-09',
  today: '2026-12-09',
  timezone: TZ,
  salon: { start: 540, end: 1020 },
  span: { start: 540, end: 1020 },
  now: 670,
  categories: [],
  stylists: [
    { id: 'mike', displayName: 'Mike', windows: [], serviceIds: [] },
    { id: 'emma', displayName: 'Emma', windows: [], serviceIds: [] },
  ],
  visits: [visit('v1', 'mike'), visit('v2', 'emma')],
};

function business(showTakingsToStaff = false) {
  asMock(prisma.business.findUniqueOrThrow).mockResolvedValue({
    timezone: TZ,
    currency: 'CAD',
    showTakingsToStaff,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  asMock(calendarDay).mockResolvedValue(DAY);
  asMock(calculateBusinessRevenue).mockResolvedValue({ netRevenue: 412.5 });
  asMock(prisma.staff.findFirst).mockResolvedValue({ id: 'emma' });
});

describe('todayView', () => {
  it("reads the salon's today, on the salon's clock", async () => {
    business();
    const view = await todayView(
      'business-1',
      { userId: 'u1', role: 'OWNER' },
      NOW
    );
    expect(calendarDay).toHaveBeenCalledWith('business-1', '2026-12-09', NOW);
    expect(view.now).toBe(11 * 60 + 10);
    expect(view.currency).toBe('CAD');
  });

  it('gives owners the whole salon and the takings for the salon day', async () => {
    business();
    const view = await todayView(
      'business-1',
      { userId: 'u1', role: 'OWNER' },
      NOW
    );
    expect(view.mode).toBe('salon');
    expect(view.day.visits).toHaveLength(2);
    expect(view.takings).toBe(412.5);
    expect(calculateBusinessRevenue).toHaveBeenCalledWith(
      'business-1',
      new Date('2026-12-09T06:00:00Z'),
      new Date('2026-12-10T06:00:00Z')
    );
  });

  it('gives a stylist only their own day, and no takings by default', async () => {
    business();
    const view = await todayView(
      'business-1',
      { userId: 'u2', role: 'STAFF' },
      NOW
    );
    expect(prisma.staff.findFirst).toHaveBeenCalledWith({
      where: { businessId: 'business-1', userId: 'u2' },
      select: { id: true },
    });
    expect(view.mode).toBe('stylist');
    expect(view.day.visits.map(each => each.id)).toEqual(['v2']);
    expect(view.takings).toBeNull();
    expect(calculateBusinessRevenue).not.toHaveBeenCalled();
  });

  it('gives a stylist the takings once the owner turns them on', async () => {
    business(true);
    const view = await todayView(
      'business-1',
      { userId: 'u2', role: 'STAFF' },
      NOW
    );
    expect(view.takings).toBe(412.5);
  });

  it('sends a shared device no takings and clients by initial (#163)', async () => {
    business(true);
    asMock(calendarDay).mockResolvedValue({
      ...DAY,
      visits: [
        {
          ...visit('v1', 'mike'),
          client: {
            ...visit('v1', 'mike').client,
            firstName: 'Ana',
            lastName: 'Martinez',
            name: 'Ana Martinez',
          },
        },
      ],
    });
    const view = await todayView(
      'business-1',
      { userId: 'u1', role: 'OWNER', shared: true },
      NOW
    );
    expect(view.takings).toBeNull();
    expect(calculateBusinessRevenue).not.toHaveBeenCalled();
    expect(view.day.visits[0].client).toMatchObject({
      name: 'Ana M.',
      lastName: 'M.',
    });
    expect(JSON.stringify(view)).not.toContain('Martinez');
  });

  it('gives each gap the instant it starts, for the booking sheet', async () => {
    business();
    asMock(calendarDay).mockResolvedValue({
      ...DAY,
      stylists: [
        {
          id: 'mike',
          displayName: 'Mike',
          windows: [{ start: 9 * 60, end: 17 * 60 }],
          serviceIds: [],
        },
      ],
      visits: [],
    });
    const view = await todayView(
      'business-1',
      { userId: 'u1', role: 'OWNER' },
      NOW
    );
    // 11:10 rounds up to 11:15 at the salon: 17:15 UTC in Regina.
    expect(view.gaps).toEqual([
      {
        staffId: 'mike',
        start: 11 * 60 + 15,
        end: 17 * 60,
        startTime: '2026-12-09T17:15:00.000Z',
      },
    ]);
  });

  it('gives a member with no stylist record an empty day, not the salon', async () => {
    business();
    asMock(prisma.staff.findFirst).mockResolvedValue(null);
    const view = await todayView(
      'business-1',
      { userId: 'u3', role: 'STAFF' },
      NOW
    );
    expect(view.day.visits).toEqual([]);
    expect(view.figures.visits).toBe(0);
  });
});
