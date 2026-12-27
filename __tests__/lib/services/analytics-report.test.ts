import { prisma } from '@/lib/prisma';
import {
  analyticsReport,
  parseAnalyticsRange,
} from '@/lib/services/analytics-report';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';

/**
 * Analytics showed "-100% vs last period", a 94% utilisation that was
 * Math.random(), and revenue that was completed appointments times $75, all
 * bucketed on the server's calendar (#123). One test per figure.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    sale: { findMany: jest.fn() },
    transaction: { findMany: jest.fn() },
    appointment: { findMany: jest.fn() },
    staff: { findMany: jest.fn() },
  },
}));

const LA = 'America/Los_Angeles';
// 08:00 in Los Angeles on Monday 30 November: 16:00 UTC.
const NOW = new Date('2026-11-30T16:00:00Z');
// Midnight in Los Angeles at the start of 24 November and of 1 December.
const SEVEN_DAYS_AGO = new Date('2026-11-24T08:00:00Z');
const TOMORROW = new Date('2026-12-01T08:00:00Z');

const money = (value: number) => ({ toNumber: () => value });

function sale(at: string, amount: number, staffId: string | null = null) {
  return {
    subtotal: money(amount),
    takenAt: new Date(at),
    lines: [{ staffId, amount: money(amount) }],
  };
}

function refund(at: string, amount: number, staffId: string | null = null) {
  return {
    amount: money(amount),
    createdAt: new Date(at),
    refundedTaxes: [],
    sale: { lines: [{ staffId, amount: money(amount) }] },
  };
}

function appointment(
  at: string,
  status: string,
  staffId = 'staff-1',
  services: Array<{
    serviceId: string;
    serviceName: string;
    price: number;
  }> = []
) {
  return {
    startTime: new Date(at),
    status,
    staffId,
    services: services.map(line => ({ ...line, price: money(line.price) })),
  };
}

const staffMember = (id: string, displayName: string) => ({
  id,
  displayName,
  user: { name: `${displayName} User` },
});

describe('parseAnalyticsRange', () => {
  it.each([
    ['7d', '7d'],
    ['12w', '12w'],
    [undefined, '30d'],
    ['365d', '30d'],
    [['7d', '30d'], '30d'],
  ])('reads %p as %p', (input, expected) => {
    expect(parseAnalyticsRange(input)).toBe(expected);
  });
});

describe('analyticsReport', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    asMock(prisma.sale.findMany).mockResolvedValue([]);
    asMock(prisma.transaction.findMany).mockResolvedValue([]);
    asMock(prisma.appointment.findMany).mockResolvedValue([]);
    asMock(prisma.staff.findMany).mockResolvedValue([]);
  });

  it("covers the salon's last whole days, today included", async () => {
    const report = await analyticsReport('business-1', LA, '7d', NOW);

    expect(prisma.appointment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          businessId: 'business-1',
          startTime: { gte: SEVEN_DAYS_AGO, lt: TOMORROW },
        },
      })
    );
    expect(prisma.sale.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          businessId: 'business-1',
          voidedAt: null,
          takenAt: { gte: new Date('2026-11-17T08:00:00Z'), lt: TOMORROW },
        },
      })
    );
    expect(report.revenue.series.map(point => point.label)).toEqual([
      'Nov 24',
      'Nov 25',
      'Nov 26',
      'Nov 27',
      'Nov 28',
      'Nov 29',
      'Nov 30',
    ]);
  });

  describe('revenue', () => {
    it("puts a late-evening sale on the salon's day, not UTC's", async () => {
      asMock(prisma.sale.findMany).mockResolvedValue([
        // 22:30 on 29 November in Los Angeles; already 30 November in UTC.
        sale('2026-11-30T06:30:00Z', 120),
      ]);

      const report = await analyticsReport('business-1', LA, '7d', NOW);

      expect(
        report.revenue.series.find(p => p.label === 'Nov 29')?.amount
      ).toBe(120);
      expect(
        report.revenue.series.find(p => p.label === 'Nov 30')?.amount
      ).toBe(0);
    });

    it('is sales less refunds', async () => {
      asMock(prisma.sale.findMany).mockResolvedValue([
        sale('2026-11-25T20:00:00Z', 100),
        sale('2026-11-26T20:00:00Z', 50.5),
      ]);
      asMock(prisma.transaction.findMany).mockResolvedValue([
        refund('2026-11-26T21:00:00Z', 20),
        refund('2026-11-27T21:00:00Z', 10),
      ]);

      const report = await analyticsReport('business-1', LA, '7d', NOW);

      expect(report.revenue.total).toBe(120.5);
    });

    it('compares with the same number of days just before', async () => {
      asMock(prisma.sale.findMany).mockResolvedValue([
        sale('2026-11-20T20:00:00Z', 300),
        sale('2026-11-23T07:59:00Z', 40), // 23:59 on 22 November, LA
        sale('2026-11-28T20:00:00Z', 200),
      ]);

      const report = await analyticsReport('business-1', LA, '7d', NOW);

      expect(report.revenue).toMatchObject({ total: 200, previous: 340 });
    });

    it('is 0 for a salon with no sales, not an invented figure', async () => {
      asMock(prisma.appointment.findMany).mockResolvedValue([
        appointment('2026-11-28T18:00:00Z', 'COMPLETED'),
      ]);

      const report = await analyticsReport('business-1', LA, '7d', NOW);

      expect(report.revenue.total).toBe(0);
      expect(report.revenue.previous).toBe(0);
    });
  });

  describe('appointments', () => {
    it('counts each outcome, and booked leaves out cancellations', async () => {
      asMock(prisma.appointment.findMany).mockResolvedValue([
        appointment('2026-11-25T18:00:00Z', 'COMPLETED'),
        appointment('2026-11-25T19:00:00Z', 'COMPLETED'),
        appointment('2026-11-26T18:00:00Z', 'COMPLETED'),
        appointment('2026-11-26T19:00:00Z', 'NO_SHOW'),
        appointment('2026-11-27T18:00:00Z', 'CANCELLED'),
        appointment('2026-11-30T22:00:00Z', 'CONFIRMED'),
        appointment('2026-11-30T23:00:00Z', 'SCHEDULED'),
      ]);

      const report = await analyticsReport('business-1', LA, '7d', NOW);

      expect(report.appointments).toMatchObject({
        booked: 6,
        completed: 3,
        noShow: 1,
        cancelled: 1,
        completionRate: 0.75,
      });
      expect(
        report.appointments.series.find(p => p.label === 'Nov 30')
      ).toEqual({
        label: 'Nov 30',
        completed: 0,
        upcoming: 2,
        cancelled: 0,
        noShow: 0,
      });
    });

    it('has no completion rate when nothing has finished', async () => {
      asMock(prisma.appointment.findMany).mockResolvedValue([
        appointment('2026-11-30T22:00:00Z', 'SCHEDULED'),
      ]);

      const report = await analyticsReport('business-1', LA, '7d', NOW);

      expect(report.appointments.completionRate).toBeNull();
    });

    it('keeps days whole across the end of daylight saving time', async () => {
      asMock(prisma.appointment.findMany).mockResolvedValue([
        // 23:30 on Sunday 1 November in Los Angeles, after clocks went back.
        appointment('2026-11-02T07:30:00Z', 'COMPLETED'),
      ]);

      const report = await analyticsReport('business-1', LA, '30d', NOW);

      // 1 November was 25 hours long; a fixed 24-hour step would have put
      // this in 2 November.
      expect(report.appointments.series[0]).toMatchObject({
        label: 'Nov 1',
        completed: 1,
      });
    });
  });

  it('groups twelve weeks into weeks ending today', async () => {
    asMock(prisma.sale.findMany).mockResolvedValue([
      sale('2026-11-30T15:00:00Z', 10), // this morning
      sale('2026-11-23T20:00:00Z', 20), // 23 November: the week before
      sale('2026-11-24T20:00:00Z', 30), // 24 November: this week
    ]);

    const report = await analyticsReport('business-1', LA, '12w', NOW);

    expect(report.bucket).toBe('week');
    expect(report.revenue.series).toHaveLength(12);
    expect(report.revenue.series[0].label).toBe('Sep 8');
    expect(report.revenue.series.slice(-2)).toEqual([
      { label: 'Nov 17', amount: 20 },
      { label: 'Nov 24', amount: 40 },
    ]);
  });

  it('ranks services by completed bookings, at the price they were booked at', async () => {
    const cut = { serviceId: 'cut', serviceName: 'Cut', price: 45 };
    const colour = { serviceId: 'colour', serviceName: 'Colour', price: 120 };
    asMock(prisma.appointment.findMany).mockResolvedValue([
      appointment('2026-11-25T18:00:00Z', 'COMPLETED', 'staff-1', [cut]),
      appointment('2026-11-25T19:00:00Z', 'COMPLETED', 'staff-1', [
        { ...cut, price: 50 },
        colour,
      ]),
      appointment('2026-11-26T18:00:00Z', 'CANCELLED', 'staff-1', [colour]),
      appointment('2026-11-26T19:00:00Z', 'NO_SHOW', 'staff-1', [colour]),
    ]);

    const report = await analyticsReport('business-1', LA, '7d', NOW);

    expect(report.services).toEqual([
      { serviceId: 'cut', name: 'Cut', count: 2, bookedValue: 95 },
      { serviceId: 'colour', name: 'Colour', count: 1, bookedValue: 120 },
    ]);
  });

  it('credits each stylist with their own sales and completed appointments', async () => {
    asMock(prisma.staff.findMany).mockResolvedValue([
      staffMember('staff-1', 'Sam'),
      staffMember('staff-2', 'Ari'),
      staffMember('staff-3', 'Idle'),
    ]);
    asMock(prisma.transaction.findMany).mockResolvedValue([
      refund('2026-11-26T21:00:00Z', 30, 'staff-2'),
    ]);
    asMock(prisma.sale.findMany).mockResolvedValue([
      sale('2026-11-25T20:00:00Z', 80, 'staff-1'),
      sale('2026-11-26T20:00:00Z', 200, 'staff-2'),
      sale('2026-11-26T22:00:00Z', 15), // no stylist on the sale
      sale('2026-11-20T20:00:00Z', 999, 'staff-1'), // previous range
    ]);
    asMock(prisma.appointment.findMany).mockResolvedValue([
      appointment('2026-11-25T18:00:00Z', 'COMPLETED', 'staff-1'),
      appointment('2026-11-25T19:00:00Z', 'COMPLETED', 'staff-1'),
      appointment('2026-11-26T18:00:00Z', 'COMPLETED', 'staff-2'),
      appointment('2026-11-26T19:00:00Z', 'NO_SHOW', 'staff-3'),
    ]);

    const report = await analyticsReport('business-1', LA, '7d', NOW);

    expect(report.staff).toEqual([
      { staffId: 'staff-2', name: 'Ari', revenue: 170, completed: 1 },
      { staffId: 'staff-1', name: 'Sam', revenue: 80, completed: 2 },
    ]);
    expect(prisma.staff.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { businessId: 'business-1' } })
    );
  });
});
