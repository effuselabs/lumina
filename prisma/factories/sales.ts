/**
 * A sale for every finished visit in the demo salon (#267).
 *
 * This replaced a factory that drew 400 unconnected transactions at random,
 * so a visit could be paid for three times, or refunded without ever being
 * paid for, and refunds were stored negative (#118). These are the records
 * that taking payment makes.
 */

import { faker } from '@faker-js/faker';
import type { PaymentMethod, Prisma, PrismaClient } from '@prisma/client';
import { fromCents, saleTotals, toCents } from '../../lib/sales/totals';
import type { SeedConfiguration } from './types';

type Financial = SeedConfiguration['financial'];

const BATCH = 50;

const visitSelect = {
  id: true,
  clientId: true,
  staffId: true,
  endTime: true,
  services: {
    select: { serviceId: true, serviceName: true, price: true },
    orderBy: { serviceOrder: 'asc' },
  },
} satisfies Prisma.AppointmentSelect;

type FinishedVisit = Prisma.AppointmentGetPayload<{
  select: typeof visitSelect;
}>;

function paymentMethod(mix: Financial['paymentMethods']): PaymentMethod {
  return faker.helpers.weightedArrayElement<PaymentMethod>([
    { value: 'CASH', weight: mix.cash },
    { value: 'CARD', weight: mix.card },
    { value: 'DIGITAL_WALLET', weight: mix.digital },
    { value: 'OTHER', weight: mix.other },
  ]);
}

function saleFor(
  visit: FinishedVisit,
  number: number,
  business: { id: string; currency: string },
  config: Financial
): Prisma.SaleUncheckedCreateInput {
  const { total: cents } = saleTotals(
    visit.services.map(line => ({
      amount: toCents(line.price),
      taxRateIds: [],
    })),
    []
  );
  const total = fromCents(cents);
  const method = paymentMethod(config.paymentMethods);
  const money = {
    businessId: business.id,
    appointmentId: visit.id,
    status: 'COMPLETED',
    currency: business.currency,
    createdAt: visit.endTime,
    paymentMethod: method,
  } as const;

  const transactions: Prisma.TransactionUncheckedCreateWithoutSaleInput[] = [
    { ...money, type: 'PAYMENT', amount: total },
  ];
  if (faker.datatype.boolean(config.tips.share)) {
    const [min, max] = config.tips.percentRange;
    const percent = faker.number.int({ min, max });
    transactions.push({
      ...money,
      type: 'TIP',
      // To the dollar, as people tip.
      amount: Math.round((total * percent) / 100),
      staffId: visit.staffId,
    });
  }
  if (faker.datatype.boolean(config.refunds.share)) {
    transactions.push({
      ...money,
      type: 'REFUND',
      amount: fromCents(Math.round(cents / 2)),
      description: 'Not what was asked for',
    });
  }

  return {
    businessId: business.id,
    number,
    appointmentId: visit.id,
    clientId: visit.clientId,
    subtotal: total,
    total,
    currency: business.currency,
    takenAt: visit.endTime,
    createdAt: visit.endTime,
    lines: {
      create: visit.services.map((line, index) => ({
        position: index + 1,
        kind: 'SERVICE',
        serviceId: line.serviceId,
        staffId: visit.staffId,
        name: line.serviceName,
        unitPrice: line.price,
        amount: line.price,
      })),
    },
    transactions: { create: transactions },
  };
}

/** One sale per finished visit, oldest first, so the numbers follow time. */
export async function seedSales(
  prisma: PrismaClient,
  business: { id: string; currency: string },
  config: Financial,
  now: Date
): Promise<number> {
  const visits = await prisma.appointment.findMany({
    where: {
      businessId: business.id,
      status: 'COMPLETED',
      endTime: { lte: now },
    },
    select: visitSelect,
    // Not by id, which is random: the draws have to come out the same.
    orderBy: [{ endTime: 'asc' }, { staff: { displayName: 'asc' } }],
  });

  for (let from = 0; from < visits.length; from += BATCH) {
    await prisma.$transaction(
      visits.slice(from, from + BATCH).map((visit, index) =>
        prisma.sale.create({
          data: saleFor(visit, from + index + 1, business, config),
        })
      )
    );
  }
  await prisma.business.update({
    where: { id: business.id },
    data: { lastSaleNumber: visits.length },
  });
  return visits.length;
}
