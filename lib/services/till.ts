import { salonToday } from '@/lib/booking/booking-days';
import { prisma } from '@/lib/prisma';
import { type DayTotals, dayTotals, expectedCash } from '@/lib/sales/day';
import { fromCents, toCents } from '@/lib/sales/totals';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { businessDayBounds, toDateKey } from './business-time';

/**
 * The day's sales, and closing the till (#269). Everything is read from the
 * sales themselves, so a closed day shows what it always did: sales aren't
 * edited, and a sale can't be voided once its day is closed.
 */

/** A `YYYY-MM-DD` day as the date column holds it. */
const dateColumn = (date: string) => new Date(`${date}T00:00:00.000Z`);

const dayKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(date => {
    const day = dateColumn(date);
    return !Number.isNaN(day.getTime()) && toDateKey(day) === date;
  });

/** The day from the address: today for none, one to come, or nonsense. */
export function dayFrom(value: unknown, today: string): string {
  const parsed = dayKey.safeParse(value);
  return parsed.success && parsed.data <= today ? parsed.data : today;
}

export interface TillRecord {
  id: string;
  date: string;
  openingFloat: number;
  paidOut: number;
  expected: number;
  counted: number;
  /** Counted less expected: short when negative. */
  difference: number;
  note: string | null;
  closedAt: string;
  closedBy: string | null;
}

const closeSelect = {
  id: true,
  date: true,
  openingFloat: true,
  paidOut: true,
  expected: true,
  counted: true,
  note: true,
  closedAt: true,
  closedBy: { select: { name: true } },
} satisfies Prisma.TillCloseSelect;

function record(
  row: Prisma.TillCloseGetPayload<{ select: typeof closeSelect }>
): TillRecord {
  const expected = toCents(row.expected);
  const counted = toCents(row.counted);
  return {
    id: row.id,
    date: toDateKey(row.date),
    openingFloat: toCents(row.openingFloat),
    paidOut: toCents(row.paidOut),
    expected,
    counted,
    difference: counted - expected,
    note: row.note,
    closedAt: row.closedAt.toISOString(),
    closedBy: row.closedBy?.name ?? null,
  };
}

async function totalsFor(
  businessId: string,
  { startOfDay, endOfDay }: { startOfDay: Date; endOfDay: Date }
): Promise<DayTotals> {
  const within = { gte: startOfDay, lte: endOfDay };
  const [sales, moved] = await Promise.all([
    prisma.sale.findMany({
      where: { businessId, voidedAt: null, takenAt: within },
      select: {
        subtotal: true,
        cashRounding: true,
        taxes: {
          where: { refundId: null },
          select: { name: true, rate: true, amount: true },
        },
      },
    }),
    prisma.transaction.findMany({
      where: {
        businessId,
        status: 'COMPLETED',
        type: { in: ['PAYMENT', 'TIP', 'REFUND'] },
        createdAt: within,
        sale: { voidedAt: null },
      },
      select: {
        type: true,
        paymentMethod: true,
        amount: true,
        staff: { select: { displayName: true } },
      },
    }),
  ]);
  return dayTotals(
    sales.map(sale => ({
      subtotal: toCents(sale.subtotal),
      cashRounding: toCents(sale.cashRounding),
      taxes: sale.taxes.map(tax => ({
        name: tax.name,
        rate: Number(tax.rate),
        amount: toCents(tax.amount),
      })),
    })),
    moved.map(row => ({
      type: row.type as 'PAYMENT' | 'TIP' | 'REFUND',
      method: row.paymentMethod ?? 'OTHER',
      amount: toCents(row.amount),
      stylist: row.staff?.displayName ?? null,
    }))
  );
}

export interface SalesDay {
  date: string;
  today: string;
  timezone: string;
  currency: string;
  totals: DayTotals;
  sales: {
    id: string;
    number: number;
    takenAt: string;
    appointmentId: string | null;
    clientName: string;
    what: string;
    total: number;
    voided: boolean;
  }[];
  /** Done that day and not paid for. */
  unpaid: { id: string; clientName: string }[];
  /** Over, and nobody has said how they went. */
  unfinished: number;
  /** Newest first: the first is the one that stands. */
  closes: TillRecord[];
  /** Money has moved since the day was last closed. */
  movedSince: boolean;
  /** The float to start from: the day's own, or the last one used. */
  usualFloat: number;
  /** The last days closed before this one. */
  recent: TillRecord[];
}

export async function salesDay(
  businessId: string,
  wanted: unknown,
  now: Date = new Date()
): Promise<SalesDay> {
  const { timezone, currency } = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { timezone: true, currency: true },
  });
  const today = salonToday(timezone, now);
  const date = dayFrom(wanted, today);
  const bounds = businessDayBounds(date, timezone);
  const within = { gte: bounds.startOfDay, lte: bounds.endOfDay };
  const clientName = (client: { firstName: string; lastName: string } | null) =>
    client && `${client.firstName} ${client.lastName}`.trim();

  const [totals, sales, visits, unfinished, closes, earlier] =
    await Promise.all([
      totalsFor(businessId, bounds),
      prisma.sale.findMany({
        where: { businessId, takenAt: within },
        select: {
          id: true,
          number: true,
          takenAt: true,
          appointmentId: true,
          total: true,
          voidedAt: true,
          client: { select: { firstName: true, lastName: true } },
          appointment: { select: { clientName: true } },
          lines: { select: { name: true }, orderBy: { position: 'asc' } },
        },
        orderBy: { number: 'desc' },
      }),
      prisma.appointment.findMany({
        where: {
          businessId,
          startTime: within,
          status: 'COMPLETED',
          sales: { none: { voidedAt: null } },
        },
        select: {
          id: true,
          clientName: true,
          client: { select: { firstName: true, lastName: true } },
        },
        orderBy: { startTime: 'asc' },
      }),
      prisma.appointment.count({
        where: {
          businessId,
          startTime: within,
          endTime: { lte: now },
          status: { in: ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'] },
        },
      }),
      prisma.tillClose.findMany({
        where: { businessId, date: dateColumn(date) },
        select: closeSelect,
        orderBy: { closedAt: 'desc' },
      }),
      prisma.tillClose.findMany({
        where: { businessId, date: { lt: dateColumn(date) } },
        select: closeSelect,
        orderBy: [{ date: 'desc' }, { closedAt: 'desc' }],
        distinct: ['date'],
        take: 7,
      }),
    ]);

  const last = closes[0];
  const recent = earlier.map(record);
  return {
    date,
    today,
    timezone,
    currency,
    totals,
    sales: sales.map(sale => ({
      id: sale.id,
      number: sale.number,
      takenAt: sale.takenAt.toISOString(),
      appointmentId: sale.appointmentId,
      clientName:
        clientName(sale.client) ?? sale.appointment?.clientName ?? 'Walk-in',
      what: sale.lines.map(line => line.name).join(', '),
      total: toCents(sale.total),
      voided: sale.voidedAt !== null,
    })),
    unpaid: visits.map(visit => ({
      id: visit.id,
      clientName: clientName(visit.client) ?? visit.clientName ?? 'Walk-in',
    })),
    unfinished,
    closes: closes.map(record),
    movedSince: last
      ? toCents(last.expected) !==
        expectedCash(toCents(last.openingFloat), totals, toCents(last.paidOut))
      : false,
    usualFloat: toCents(last?.openingFloat ?? earlier[0]?.openingFloat ?? 0),
    recent,
  };
}

const cents = z.number().int().min(0).max(9_999_999);

export const closeTillSchema = z.strictObject({
  date: dayKey,
  openingFloat: cents,
  paidOut: cents,
  counted: cents,
  /** What the screen said should be there; refused if it no longer is. */
  expected: z.number().int().min(-9_999_999).max(99_999_999),
  note: z
    .string()
    .trim()
    .max(300)
    .transform(text => text || null),
});

export type CloseTill = z.input<typeof closeTillSchema>;

/** Count a day's drawer. Says why not, when it can't. */
export async function closeTill(
  businessId: string,
  closedById: string,
  input: z.output<typeof closeTillSchema>,
  now: Date = new Date()
): Promise<'closed' | 'not-yet' | 'changed'> {
  const { timezone } = await prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { timezone: true },
  });
  if (input.date > salonToday(timezone, now)) return 'not-yet';
  const totals = await totalsFor(
    businessId,
    businessDayBounds(input.date, timezone)
  );
  const expected = expectedCash(input.openingFloat, totals, input.paidOut);
  if (expected !== input.expected) return 'changed';
  await prisma.tillClose.create({
    data: {
      businessId,
      date: dateColumn(input.date),
      openingFloat: fromCents(input.openingFloat),
      paidOut: fromCents(input.paidOut),
      expected: fromCents(expected),
      counted: fromCents(input.counted),
      note: input.note,
      closedAt: now,
      closedById,
    },
  });
  return 'closed';
}

/** When a day was last closed, or null: its sales can't be voided after. */
export async function lastClosed(
  db: Prisma.TransactionClient,
  businessId: string,
  date: string
): Promise<Date | null> {
  const close = await db.tillClose.findFirst({
    where: { businessId, date: dateColumn(date) },
    orderBy: { closedAt: 'desc' },
    select: { closedAt: true },
  });
  return close?.closedAt ?? null;
}
