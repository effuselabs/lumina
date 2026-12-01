import { prisma } from '@/lib/prisma';
import { DateTime } from 'luxon';
import { z } from 'zod';
import {
  ANALYTICS_RANGES,
  type AnalyticsRange,
} from '@/lib/services/analytics-ranges';

/**
 * The Analytics & Reports page, read from the business's records in the
 * salon's timezone.
 *
 * The page used to fetch `/api/dashboard/charts`, which bucketed by the
 * server's calendar day, priced every completed appointment at an assumed
 * $75, drew a $500 "target" from nowhere, and gave each stylist a random
 * utilisation of 85–100% and a random rating. "Vs last period" compared the
 * first bar with the last, so a quiet final day read as -100% (#123).
 *
 * Revenue here is what `calculateBusinessRevenue` counts — completed
 * payments less refunds — so it agrees with the dashboard and the financial
 * reports. Figures with no record behind them (utilisation, ratings,
 * commission, targets) are not shown.
 */

const rangeSchema = z.enum(
  Object.keys(ANALYTICS_RANGES) as [AnalyticsRange, ...AnalyticsRange[]]
);

/** The range from the page's `?range=`; anything unrecognised is 30 days. */
export function parseAnalyticsRange(value: unknown): AnalyticsRange {
  const parsed = rangeSchema.safeParse(value);
  return parsed.success ? parsed.data : '30d';
}

export interface RevenuePoint {
  /** The bucket's first day on the salon's calendar, e.g. "Nov 24". */
  label: string;
  amount: number;
}

export interface AppointmentPoint {
  label: string;
  completed: number;
  /** Scheduled, confirmed or in progress: not yet reached an outcome. */
  upcoming: number;
  cancelled: number;
  noShow: number;
}

export interface ServiceFigure {
  serviceId: string;
  name: string;
  /** Completed appointments that included the service. */
  count: number;
  /** The service's price as booked, summed over those appointments. */
  bookedValue: number;
}

export interface StaffFigure {
  staffId: string;
  name: string;
  /** Payments less refunds attributed to the staff member. */
  revenue: number;
  completed: number;
}

export interface AnalyticsReport {
  range: AnalyticsRange;
  /** "the last 30 days", for headings and notes. */
  rangeLabel: string;
  bucket: 'day' | 'week';
  revenue: {
    total: number;
    /** The same number of days immediately before. */
    previous: number;
    series: RevenuePoint[];
  };
  appointments: {
    /** Every appointment in the range except cancelled ones. */
    booked: number;
    completed: number;
    noShow: number;
    cancelled: number;
    /** Completed over completed plus no-shows; null when none finished. */
    completionRate: number | null;
    series: AppointmentPoint[];
  };
  /** Most-booked first, at most six. */
  services: ServiceFigure[];
  /** Highest revenue first; staff with nothing in the range are left out. */
  staff: StaffFigure[];
}

const UPCOMING = new Set(['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS']);

/**
 * Bucket boundaries on the salon's calendar: the range ends at the end of the
 * salon's today. Stepping in the salon's zone keeps a DST day 23 or 25 hours
 * long instead of shifting every later boundary by an hour.
 */
function buckets(now: Date, timezone: string, range: AnalyticsRange) {
  const { days, bucketDays } = ANALYTICS_RANGES[range];
  const end = DateTime.fromJSDate(now)
    .setZone(timezone)
    .startOf('day')
    .plus({ days: 1 });
  const start = end.minus({ days });
  const count = days / bucketDays;
  const starts = Array.from({ length: count }, (_, i) =>
    start.plus({ days: i * bucketDays })
  );

  return {
    start: start.toJSDate(),
    end: end.toJSDate(),
    previousStart: start.minus({ days }).toJSDate(),
    labels: starts.map(day => day.toFormat('LLL d')),
    /** Index of the bucket holding `instant`, or -1 outside the range. */
    indexOf(instant: Date) {
      const time = instant.getTime();
      if (time < start.toMillis() || time >= end.toMillis()) return -1;
      let index = 0;
      while (index + 1 < count && starts[index + 1].toMillis() <= time) {
        index++;
      }
      return index;
    },
  };
}

/** A refund reduces revenue whichever sign it was stored with. */
function netAmount(type: string, amount: { toNumber(): number }) {
  const value = Math.abs(amount.toNumber());
  return type === 'REFUND' ? -value : value;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

export async function analyticsReport(
  businessId: string,
  timezone: string,
  range: AnalyticsRange,
  now: Date = new Date()
): Promise<AnalyticsReport> {
  const window = buckets(now, timezone, range);

  const [transactions, appointments, staff] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        businessId,
        status: 'COMPLETED',
        type: { in: ['PAYMENT', 'REFUND'] },
        createdAt: { gte: window.previousStart, lt: window.end },
      },
      select: { type: true, amount: true, createdAt: true, staffId: true },
    }),
    prisma.appointment.findMany({
      where: {
        businessId,
        startTime: { gte: window.start, lt: window.end },
      },
      select: {
        startTime: true,
        status: true,
        staffId: true,
        services: {
          select: { serviceId: true, serviceName: true, price: true },
        },
      },
    }),
    prisma.staff.findMany({
      where: { businessId },
      select: {
        id: true,
        displayName: true,
        user: { select: { name: true } },
      },
    }),
  ]);

  const revenueSeries = window.labels.map(label => ({ label, amount: 0 }));
  const staffRevenue = new Map<string, number>();
  let revenueTotal = 0;
  let revenuePrevious = 0;

  for (const transaction of transactions) {
    const amount = netAmount(transaction.type, transaction.amount);
    const index = window.indexOf(transaction.createdAt);
    if (index === -1) {
      revenuePrevious += amount;
      continue;
    }
    revenueTotal += amount;
    revenueSeries[index].amount += amount;
    if (transaction.staffId) {
      staffRevenue.set(
        transaction.staffId,
        (staffRevenue.get(transaction.staffId) ?? 0) + amount
      );
    }
  }

  const appointmentSeries: AppointmentPoint[] = window.labels.map(label => ({
    label,
    completed: 0,
    upcoming: 0,
    cancelled: 0,
    noShow: 0,
  }));
  const staffCompleted = new Map<string, number>();
  const services = new Map<string, ServiceFigure>();

  for (const appointment of appointments) {
    const point = appointmentSeries[window.indexOf(appointment.startTime)];
    if (!point) continue;

    if (appointment.status === 'COMPLETED') {
      point.completed++;
      staffCompleted.set(
        appointment.staffId,
        (staffCompleted.get(appointment.staffId) ?? 0) + 1
      );
      for (const line of appointment.services) {
        const figure = services.get(line.serviceId) ?? {
          serviceId: line.serviceId,
          name: line.serviceName,
          count: 0,
          bookedValue: 0,
        };
        figure.count++;
        figure.bookedValue += line.price.toNumber();
        services.set(line.serviceId, figure);
      }
    } else if (appointment.status === 'CANCELLED') {
      point.cancelled++;
    } else if (appointment.status === 'NO_SHOW') {
      point.noShow++;
    } else if (UPCOMING.has(appointment.status)) {
      point.upcoming++;
    }
  }

  const sum = (key: keyof Omit<AppointmentPoint, 'label'>) =>
    appointmentSeries.reduce((total, point) => total + point[key], 0);
  const completed = sum('completed');
  const noShow = sum('noShow');
  const cancelled = sum('cancelled');
  const booked = completed + noShow + sum('upcoming');

  const staffFigures = staff
    .map(member => ({
      staffId: member.id,
      name: member.displayName || member.user.name || 'Unnamed',
      revenue: round2(staffRevenue.get(member.id) ?? 0),
      completed: staffCompleted.get(member.id) ?? 0,
    }))
    .filter(figure => figure.revenue !== 0 || figure.completed > 0)
    .sort((a, b) => b.revenue - a.revenue || b.completed - a.completed);

  const { bucketDays, label } = ANALYTICS_RANGES[range];

  return {
    range,
    rangeLabel: `the last ${label}`,
    bucket: bucketDays === 1 ? 'day' : 'week',
    revenue: {
      total: round2(revenueTotal),
      previous: round2(revenuePrevious),
      series: revenueSeries.map(point => ({
        ...point,
        amount: round2(point.amount),
      })),
    },
    appointments: {
      booked,
      completed,
      noShow,
      cancelled,
      completionRate:
        completed + noShow === 0 ? null : completed / (completed + noShow),
      series: appointmentSeries,
    },
    services: [...services.values()]
      .map(figure => ({ ...figure, bookedValue: round2(figure.bookedValue) }))
      .sort((a, b) => b.count - a.count || b.bookedValue - a.bookedValue)
      .slice(0, 6),
    staff: staffFigures,
  };
}
