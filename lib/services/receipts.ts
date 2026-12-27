import { DATE_FORMAT, inBusinessZone } from '@/lib/email/appointment-time';
import { createEmailProvider } from '@/lib/email/provider';
import ReceiptEmail, {
  type ReceiptData,
  receiptText,
  receiptWords,
} from '@/lib/email/templates/receipt-email';
import { prisma } from '@/lib/prisma';
import { methodName } from '@/lib/sales/settle';
import { toCents } from '@/lib/sales/totals';
import type { Prisma } from '@prisma/client';
import { render } from '@react-email/render';
import { randomUUID } from 'crypto';
import { SaleError } from './sales';

/** A sale as its client keeps it (#284). */

const SALE = {
  id: true,
  number: true,
  total: true,
  cashRounding: true,
  currency: true,
  takenAt: true,
  voidedAt: true,
  lines: {
    select: { name: true, quantity: true, amount: true },
    orderBy: { position: 'asc' },
  },
  taxes: {
    // A refund's share of the tax is in the refund.
    where: { refundId: null },
    select: {
      name: true,
      rate: true,
      amount: true,
      taxRate: { select: { registrationNumber: true } },
    },
  },
  transactions: {
    select: {
      type: true,
      amount: true,
      paymentMethod: true,
      staff: { select: { displayName: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
  client: { select: { email: true } },
  appointment: { select: { clientEmail: true } },
  business: {
    select: {
      name: true,
      address: true,
      phone: true,
      email: true,
      timezone: true,
    },
  },
} satisfies Prisma.SaleSelect;

type Sale = Prisma.SaleGetPayload<{ select: typeof SALE }>;

function receiptOf(sale: Sale): ReceiptData {
  const { business, currency } = sale;
  const by = (row: Sale['transactions'][number]) =>
    methodName(row.paymentMethod ?? 'OTHER', currency).toLowerCase();
  const of = (type: 'PAYMENT' | 'TIP' | 'REFUND') =>
    sale.transactions.filter(row => row.type === type);
  const rounding = toCents(sale.cashRounding);
  return {
    number: sale.number,
    businessName: business.name,
    businessAddress: business.address ?? undefined,
    businessPhone: business.phone ?? undefined,
    businessEmail: business.email ?? undefined,
    date: inBusinessZone(sale.takenAt, business.timezone, DATE_FORMAT),
    currency,
    lines: sale.lines.map(({ name, quantity, amount }) => ({
      label: quantity > 1 ? `${name} × ${quantity}` : name,
      amount: toCents(amount),
    })),
    taxes: sale.taxes.map(({ name, rate, amount }) => ({
      label: `${name} ${Number(rate)}%`,
      amount: toCents(amount),
    })),
    total: toCents(sale.total),
    paid: [
      ...(rounding ? [{ label: 'Rounded for cash', amount: rounding }] : []),
      ...of('PAYMENT').map(row => ({
        label: `Paid with ${by(row)}`,
        amount: toCents(row.amount),
      })),
      ...of('TIP').map(row => ({
        label: `Tip${row.staff ? ` for ${row.staff.displayName}` : ''}, ${by(row)}`,
        amount: toCents(row.amount),
      })),
      ...of('REFUND').map(row => ({
        label: `Refunded with ${by(row)}`,
        amount: -toCents(row.amount),
      })),
    ],
    registrations: sale.taxes.flatMap(({ name, taxRate }) =>
      taxRate?.registrationNumber
        ? [`${name} ${taxRate.registrationNumber}`]
        : []
    ),
  };
}

/**
 * Email a sale's receipt: to the address its visit was booked with, unless
 * another is asked for. That one is used once and kept nowhere.
 */
export async function sendReceipt(
  businessId: string,
  saleId: string,
  askedFor?: string
): Promise<void> {
  const sale = await prisma.sale.findFirst({
    where: { id: saleId, businessId },
    select: SALE,
  });
  if (!sale) throw new SaleError('NOT_FOUND', 'That sale couldn’t be found.');
  if (sale.voidedAt) {
    throw new SaleError(
      'NOT_ALLOWED',
      'This sale was voided, so it has no receipt.'
    );
  }
  const to = askedFor ?? sale.appointment?.clientEmail ?? sale.client?.email;
  if (!to) throw new SaleError('NO_EMAIL', 'Enter an email to send it to.');

  const receipt = receiptOf(sale);
  const now = new Date();
  const result = await createEmailProvider().send({
    id: randomUUID(),
    businessId,
    to,
    from: process.env.EMAIL_FROM || 'noreply@mail.uselumina.app',
    subject: receiptWords(receipt).subject,
    html: await render(ReceiptEmail(receipt)),
    text: receiptText(receipt),
    templateType: 'receipt',
    metadata: { saleId: sale.id },
    priority: 'high',
    attemptCount: 0,
    maxAttempts: 3,
    scheduledAt: now,
    createdAt: now,
  });
  if (!result.success) {
    throw new SaleError(
      'NOT_SENT',
      'The receipt didn’t send. Check the email, then try again.'
    );
  }
}
