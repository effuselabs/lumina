import { canSendEmail } from '@/lib/email/provider';
import { prisma } from '@/lib/prisma';
import {
  PAY_METHODS,
  mayCorrect,
  refundedShares,
  settle,
} from '@/lib/sales/settle';
import { type TaxRule, ratesOn } from '@/lib/sales/taxes';
import { fromCents, saleTotals, toCents } from '@/lib/sales/totals';
import type { BusinessRole, PaymentMethod, Prisma } from '@prisma/client';
import { z } from 'zod';
import { dateKeyIn } from './business-time';
import { taxRules } from './taxes';
import { lastClosed } from './till';

/**
 * Taking payment for a visit, and putting a mistake right (#267). Lumina
 * records what was paid; the money itself goes through the salon's own till
 * and terminal.
 *
 * A sale is never edited. A mistake is voided and taken again, or refunded,
 * and both keep who did it, when and why. Every function takes a business id
 * the route has already proved the caller belongs to.
 */

export class SaleError extends Error {
  constructor(
    readonly type:
      | 'NOT_FOUND'
      | 'ALREADY_PAID'
      | 'NOT_PAYABLE'
      | 'TOTAL_CHANGED'
      | 'NOT_SETTLED'
      | 'NOT_ALLOWED'
      | 'TOO_MUCH'
      | 'NO_EMAIL'
      | 'NOT_SENT',
    readonly userMessage: string
  ) {
    super(userMessage);
    this.name = 'SaleError';
  }

  get status(): number {
    switch (this.type) {
      case 'NOT_FOUND':
        return 404;
      case 'NOT_ALLOWED':
        return 403;
      case 'ALREADY_PAID':
      case 'TOTAL_CHANGED':
        return 409;
      case 'NOT_SENT':
        return 502;
      default:
        return 400;
    }
  }
}

/** Up to $99,999.99, in cents. */
const cents = z.number().int().min(0).max(9_999_999);
const method = z.enum(PAY_METHODS);

export const takeSaleSchema = z.strictObject({
  /** What each service of the visit was charged at, which may be a discount. */
  lines: z
    .array(z.strictObject({ serviceId: z.string().cuid(), price: cents }))
    .min(1)
    .max(50),
  /** Sold with the visit. */
  products: z
    .array(
      z.strictObject({
        productId: z.string().cuid(),
        quantity: z.number().int().min(1).max(99),
        /** For one of them. */
        price: cents,
      })
    )
    .max(30),
  payments: z.array(z.strictObject({ method, amount: cents })).max(6),
  tips: z
    .array(
      z.strictObject({
        staffId: z.string().cuid(),
        method,
        amount: cents.min(1),
      })
    )
    .max(10),
  /** The total on the screen: refused if the server works out another. */
  total: cents,
});

export type TakeSale = z.output<typeof takeSaleSchema>;

const visitToPay = {
  id: true,
  status: true,
  staffId: true,
  clientId: true,
  services: {
    select: {
      serviceId: true,
      serviceName: true,
      price: true,
      assignedStaffId: true,
    },
    orderBy: { serviceOrder: 'asc' },
  },
} satisfies Prisma.AppointmentSelect;

/** Record what was paid for a visit that is done. */
export async function takeSale(
  businessId: string,
  appointmentId: string,
  takenById: string,
  input: TakeSale,
  now: Date = new Date()
): Promise<{ id: string; number: number }> {
  return prisma.$transaction(async tx => {
    // One sale at a time for a visit: of two people taking payment at once,
    // the second waits here and then finds the first's.
    await tx.$queryRaw`SELECT 1 FROM "appointments" WHERE "id" = ${appointmentId} AND "businessId" = ${businessId} FOR UPDATE`;
    const visit = await tx.appointment.findFirst({
      where: { id: appointmentId, businessId },
      select: visitToPay,
    });
    if (!visit) {
      throw new SaleError('NOT_FOUND', 'That visit couldn’t be found.');
    }
    if (visit.status !== 'COMPLETED') {
      throw new SaleError('NOT_PAYABLE', 'Mark the visit done first.');
    }
    const paid = await tx.sale.findFirst({
      where: { businessId, appointmentId: visit.id, voidedAt: null },
      select: { number: true },
    });
    if (paid) {
      throw new SaleError(
        'ALREADY_PAID',
        `This visit is already paid: sale ${paid.number}.`
      );
    }

    const prices = new Map(
      input.lines.map(line => [line.serviceId, line.price])
    );
    if (prices.size !== visit.services.length) throw totalChanged();
    const services = visit.services.map(service => {
      const price = prices.get(service.serviceId);
      if (price === undefined) throw totalChanged();
      return {
        kind: 'SERVICE' as const,
        serviceId: service.serviceId,
        staffId: service.assignedStaffId ?? visit.staffId,
        name: service.serviceName,
        quantity: 1,
        unit: price,
      };
    });
    const names = new Map(
      (
        await tx.product.findMany({
          where: {
            businessId,
            isActive: true,
            id: { in: input.products.map(product => product.productId) },
          },
          select: { id: true, name: true },
        })
      ).map(product => [product.id, product.name])
    );
    const sold = input.products.map(({ productId, quantity, price }) => {
      const name = names.get(productId);
      if (name === undefined) throw totalChanged();
      return {
        kind: 'PRODUCT' as const,
        productId,
        // Sold in someone's chair: theirs, like the visit.
        staffId: visit.staffId,
        name,
        quantity,
        unit: price,
      };
    });
    const rates = await taxRules(businessId, tx);
    const lines = [...services, ...sold].map(line => ({
      ...line,
      amount: line.unit * line.quantity,
      taxRateIds: ratesOn(
        rates,
        line.kind,
        line.kind === 'SERVICE' ? line.serviceId : line.productId
      ),
    }));
    const totals = saleTotals(lines, rates);
    if (totals.total !== input.total) throw totalChanged();

    const {
      currency,
      lastSaleNumber: number,
      staff,
    } = await tx.business.update({
      where: { id: businessId },
      data: { lastSaleNumber: { increment: 1 } },
      select: {
        currency: true,
        lastSaleNumber: true,
        staff: {
          where: { id: { in: input.tips.map(tip => tip.staffId) } },
          select: { id: true },
        },
      },
    });
    const team = new Set(staff.map(person => person.id));
    if (input.tips.some(tip => !team.has(tip.staffId))) {
      throw new SaleError('NOT_FOUND', 'A tip is for someone not on the team.');
    }
    const { rounding, left } = settle(totals.total, input.payments, currency);
    if (left !== 0) {
      throw new SaleError(
        'NOT_SETTLED',
        left > 0
          ? 'The payments come to less than the total.'
          : 'The payments come to more than the total.'
      );
    }

    const money = {
      businessId,
      appointmentId: visit.id,
      userId: takenById,
      status: 'COMPLETED',
      currency,
      createdAt: now,
    } as const;
    return tx.sale.create({
      data: {
        businessId,
        number,
        appointmentId: visit.id,
        clientId: visit.clientId,
        subtotal: fromCents(totals.subtotal),
        taxTotal: fromCents(totals.taxTotal),
        total: fromCents(totals.total),
        cashRounding: fromCents(rounding),
        currency,
        takenAt: now,
        takenById,
        lines: {
          create: lines.map(({ unit, amount, ...line }, index) => ({
            ...line,
            position: index + 1,
            unitPrice: fromCents(unit),
            amount: fromCents(amount),
          })),
        },
        taxes: {
          create: totals.taxes.map(tax => ({
            taxRateId: tax.id,
            name: tax.name,
            rate: tax.rate,
            taxable: fromCents(tax.taxable),
            amount: fromCents(tax.amount),
          })),
        },
        transactions: {
          create: [
            ...input.payments
              .filter(payment => payment.amount > 0)
              .map(payment => ({
                ...money,
                type: 'PAYMENT' as const,
                paymentMethod: payment.method,
                amount: fromCents(payment.amount),
              })),
            ...input.tips.map(tip => ({
              ...money,
              type: 'TIP' as const,
              paymentMethod: tip.method,
              amount: fromCents(tip.amount),
              staffId: tip.staffId,
            })),
          ],
        },
      },
      select: { id: true, number: true },
    });
  });
}

const totalChanged = () =>
  new SaleError(
    'TOTAL_CHANGED',
    'This visit or its prices just changed. Check the new total, then try again.'
  );

const reason = z.string().trim().min(1, 'Say why, in a few words.').max(200);

export const correctSaleSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('void'), reason }),
  z.strictObject({
    action: z.literal('refund'),
    reason,
    method,
    amount: cents.min(1, 'Enter an amount to refund.'),
  }),
]);

export type CorrectSale = z.output<typeof correctSaleSchema>;

const storedSale = {
  id: true,
  number: true,
  subtotal: true,
  taxTotal: true,
  total: true,
  cashRounding: true,
  currency: true,
  takenAt: true,
  takenById: true,
  takenBy: { select: { name: true } },
  voidedAt: true,
  voidReason: true,
  voidedBy: { select: { name: true } },
  lines: {
    select: { name: true, quantity: true, amount: true },
    orderBy: { position: 'asc' },
  },
  taxes: { select: { name: true, rate: true, amount: true, refundId: true } },
  transactions: {
    select: {
      id: true,
      type: true,
      amount: true,
      paymentMethod: true,
      description: true,
      createdAt: true,
      user: { select: { name: true } },
      staff: { select: { displayName: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.SaleSelect;

type StoredSale = Prisma.SaleGetPayload<{ select: typeof storedSale }>;

const paidOn = (sale: StoredSale) =>
  toCents(sale.total) + toCents(sale.cashRounding);

const refundedOn = (sale: StoredSale) =>
  sale.transactions
    .filter(row => row.type === 'REFUND')
    .reduce((sum, row) => sum + toCents(row.amount), 0);

interface Viewer {
  userId: string;
  role: BusinessRole;
}

function rights(
  sale: StoredSale,
  viewer: Viewer,
  timezone: string,
  now: Date,
  /** When today was last closed, if it has been. */
  closedAt: Date | null
) {
  const may = mayCorrect(viewer.role, {
    takenByMe: sale.takenById === viewer.userId,
    today: dateKeyIn(sale.takenAt, timezone) === dateKeyIn(now, timezone),
    closed: closedAt !== null && closedAt >= sale.takenAt,
    voided: sale.voidedAt !== null,
  });
  const refunded = refundedOn(sale);
  return {
    // Money already given back can't be unsaid.
    void: may.void && refunded === 0,
    refund: may.refund && refunded < paidOn(sale),
  };
}

/** Void a sale, or give some of it back. */
export async function correctSale(
  businessId: string,
  saleId: string,
  viewer: Viewer,
  input: CorrectSale,
  now: Date = new Date()
): Promise<void> {
  await prisma.$transaction(async tx => {
    // Two refunds at once must not give back more than was paid.
    await tx.$queryRaw`SELECT 1 FROM "sales" WHERE "id" = ${saleId} AND "businessId" = ${businessId} FOR UPDATE`;
    const sale = await tx.sale.findFirst({
      where: { id: saleId, businessId },
      select: {
        ...storedSale,
        appointmentId: true,
        business: { select: { timezone: true } },
        taxes: {
          where: { refundId: null },
          select: {
            taxRateId: true,
            name: true,
            rate: true,
            taxable: true,
            amount: true,
            refundId: true,
          },
        },
      },
    });
    if (!sale) {
      throw new SaleError('NOT_FOUND', 'That sale couldn’t be found.');
    }
    const { timezone } = sale.business;
    const closedAt = await lastClosed(tx, businessId, dateKeyIn(now, timezone));
    const may = rights(sale, viewer, timezone, now, closedAt);

    if (input.action === 'void') {
      if (!may.void) {
        throw new SaleError(
          'NOT_ALLOWED',
          sale.voidedAt
            ? 'This sale is already voided.'
            : 'Only a sale from today, before the till is closed and with nothing refunded, can be voided, by an owner, a manager or whoever took it.'
        );
      }
      await tx.sale.update({
        where: { id: sale.id },
        data: {
          voidedAt: now,
          voidedById: viewer.userId,
          voidReason: input.reason,
          transactions: {
            updateMany: { where: {}, data: { status: 'CANCELLED' } },
          },
        },
      });
      return;
    }

    if (!may.refund) {
      throw new SaleError(
        'NOT_ALLOWED',
        'Only an owner or a manager can refund, and only what is left of a sale.'
      );
    }
    const paid = paidOn(sale);
    const before = refundedOn(sale);
    if (input.amount > paid - before) {
      throw new SaleError('TOO_MUCH', 'That is more than was paid.');
    }
    const shares = refundedShares(
      sale.taxes.map(tax => toCents(tax.amount)),
      paid,
      before,
      input.amount
    );
    const taxable = refundedShares(
      sale.taxes.map(tax => toCents(tax.taxable)),
      paid,
      before,
      input.amount
    );
    const refund = await tx.transaction.create({
      data: {
        businessId,
        saleId: sale.id,
        appointmentId: sale.appointmentId,
        userId: viewer.userId,
        type: 'REFUND',
        status: 'COMPLETED',
        amount: fromCents(input.amount),
        currency: sale.currency,
        paymentMethod: input.method,
        description: input.reason,
        createdAt: now,
      },
      select: { id: true },
    });
    await tx.saleTax.createMany({
      data: sale.taxes.map((tax, index) => ({
        saleId: sale.id,
        refundId: refund.id,
        taxRateId: tax.taxRateId,
        name: tax.name,
        rate: tax.rate,
        taxable: fromCents(taxable[index]),
        amount: fromCents(shares[index]),
      })),
    });
  });
}

/** A sale as the visit panel shows it, amounts in cents. */
export interface SaleRecord {
  id: string;
  number: number;
  takenAt: string;
  takenBy: string | null;
  subtotal: number;
  taxes: { name: string; rate: number; amount: number }[];
  total: number;
  cashRounding: number;
  lines: { name: string; quantity: number; amount: number }[];
  payments: { method: PaymentMethod; amount: number }[];
  tips: { method: PaymentMethod; amount: number; stylist: string | null }[];
  refunds: {
    method: PaymentMethod;
    amount: number;
    at: string;
    by: string | null;
    reason: string | null;
  }[];
  voided: { at: string; by: string | null; reason: string | null } | null;
  /** What can still be given back. */
  refundable: number;
  may: { void: boolean; refund: boolean };
}

/** Everything the checkout and the visit panel need about one visit's money. */
export interface VisitMoney {
  currency: string;
  timezone: string;
  /** What to charge for: the visit's services at their booked prices. */
  lines: { serviceId: string; name: string; price: number; stylist: string }[];
  /** Whose visit it is: a tip is theirs unless told otherwise. */
  staffId: string;
  team: { id: string; name: string }[];
  /** What else can go in the sale. */
  products: { id: string; name: string; price: number }[];
  taxes: TaxRule[];
  /** Newest first, voided ones included: the record of what was changed. */
  sales: SaleRecord[];
  /** Whether a receipt can be emailed from here, and where to (#284). */
  receipt: { canEmail: boolean; to: string | null };
}

export async function visitMoney(
  businessId: string,
  appointmentId: string,
  viewer: Viewer,
  now: Date = new Date()
): Promise<VisitMoney | null> {
  const [business, visit, taxes] = await Promise.all([
    prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: {
        timezone: true,
        currency: true,
        staff: {
          where: { isActive: true },
          select: { id: true, displayName: true },
          orderBy: { displayName: 'asc' },
        },
        products: {
          where: { isActive: true },
          select: { id: true, name: true, retailPrice: true },
          orderBy: { name: 'asc' },
        },
      },
    }),
    prisma.appointment.findFirst({
      where: { id: appointmentId, businessId },
      select: {
        ...visitToPay,
        staff: { select: { id: true, displayName: true } },
        clientEmail: true,
        client: { select: { email: true } },
        services: {
          select: {
            serviceId: true,
            serviceName: true,
            price: true,
            assignedStaff: { select: { displayName: true } },
          },
          orderBy: { serviceOrder: 'asc' },
        },
        sales: { select: storedSale, orderBy: { number: 'desc' } },
      },
    }),
    taxRules(businessId),
  ]);
  if (!visit) return null;
  const closedAt = visit.sales.length
    ? await lastClosed(prisma, businessId, dateKeyIn(now, business.timezone))
    : null;

  const rowsOf = (sale: StoredSale, type: 'PAYMENT' | 'TIP' | 'REFUND') =>
    sale.transactions
      .filter(row => row.type === type)
      .map(row => ({
        ...row,
        method: row.paymentMethod ?? ('OTHER' as const),
        amount: toCents(row.amount),
      }));
  // Someone who has since left can still be owed today's tip.
  const team = business.staff.some(person => person.id === visit.staff.id)
    ? business.staff
    : [visit.staff, ...business.staff];
  return {
    currency: business.currency,
    timezone: business.timezone,
    staffId: visit.staffId,
    lines: visit.services.map(service => ({
      serviceId: service.serviceId,
      name: service.serviceName,
      price: toCents(service.price),
      stylist: service.assignedStaff?.displayName ?? visit.staff.displayName,
    })),
    team: team.map(person => ({ id: person.id, name: person.displayName })),
    products: business.products.map(product => ({
      id: product.id,
      name: product.name,
      price: toCents(product.retailPrice),
    })),
    taxes,
    receipt: {
      canEmail: canSendEmail(),
      to: visit.clientEmail ?? visit.client?.email ?? null,
    },
    sales: visit.sales.map(sale => ({
      id: sale.id,
      number: sale.number,
      takenAt: sale.takenAt.toISOString(),
      takenBy: sale.takenBy?.name ?? null,
      subtotal: toCents(sale.subtotal),
      taxes: sale.taxes
        .filter(tax => tax.refundId === null)
        .map(tax => ({
          name: tax.name,
          rate: Number(tax.rate),
          amount: toCents(tax.amount),
        })),
      total: toCents(sale.total),
      cashRounding: toCents(sale.cashRounding),
      lines: sale.lines.map(line => ({
        name: line.name,
        quantity: line.quantity,
        amount: toCents(line.amount),
      })),
      payments: rowsOf(sale, 'PAYMENT').map(row => ({
        method: row.method,
        amount: row.amount,
      })),
      tips: rowsOf(sale, 'TIP').map(row => ({
        method: row.method,
        amount: row.amount,
        stylist: row.staff?.displayName ?? null,
      })),
      refunds: rowsOf(sale, 'REFUND').map(row => ({
        method: row.method,
        amount: row.amount,
        at: row.createdAt.toISOString(),
        by: row.user?.name ?? null,
        reason: row.description,
      })),
      voided: sale.voidedAt
        ? {
            at: sale.voidedAt.toISOString(),
            by: sale.voidedBy?.name ?? null,
            reason: sale.voidReason,
          }
        : null,
      refundable: paidOn(sale) - refundedOn(sale),
      may: rights(sale, viewer, business.timezone, now, closedAt),
    })),
  };
}
