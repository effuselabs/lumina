/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { createEmailProvider } from '@/lib/email/provider';
import { prisma } from '@/lib/prisma';
import { sendReceipt } from '@/lib/services/receipts';

/** A receipt says what was sold, the tax, the tip and how it was paid (#284). */

jest.mock('@/lib/prisma', () => ({
  prisma: { sale: { findFirst: jest.fn() } },
}));
jest.mock('@/lib/email/provider', () => ({
  canSendEmail: () => true,
  createEmailProvider: jest.fn(),
}));
jest.mock('@react-email/render', () => ({
  render: async (element: React.ReactElement) =>
    jest.requireActual('react-dom/server').renderToStaticMarkup(element),
}));

const row = (over: object) => ({
  type: 'PAYMENT',
  amount: 20.0,
  paymentMethod: 'CARD',
  staff: null,
  ...over,
});
const sale = {
  id: 'sale',
  number: 12,
  total: 73.5,
  cashRounding: 0.02,
  currency: 'CAD',
  // 11:30 PM on the 28th in Winnipeg.
  takenAt: new Date('2026-12-29T04:30:00Z'),
  voidedAt: null,
  lines: [
    { name: 'Cut', quantity: 1, amount: 50.0 },
    { name: 'Shampoo', quantity: 2, amount: 20.0 },
  ],
  taxes: [
    {
      name: 'GST',
      rate: '5.000',
      amount: 3.5,
      taxRate: { registrationNumber: '12345 6789 RT0001' },
    },
  ],
  transactions: [
    row({ amount: 53.52, paymentMethod: 'CASH' }),
    row({ paymentMethod: 'BANK_TRANSFER' }),
    row({ type: 'TIP', amount: 10.0, staff: { displayName: 'Emma' } }),
    row({ type: 'REFUND', amount: 5.0 }),
  ],
  client: { email: 'card@example.test' },
  appointment: { clientEmail: 'booked@example.test' },
  business: {
    name: 'Sunset',
    address: '1 Main St',
    phone: '204-555-0100',
    email: null,
    timezone: 'America/Winnipeg',
  },
};
const send = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  asMock(createEmailProvider).mockReturnValue({ send });
  asMock(prisma.sale.findFirst).mockResolvedValue(sale);
  send.mockResolvedValue({ success: true });
});

it('adds up, to the address the visit was booked with', async () => {
  await sendReceipt('salon', 'sale');
  expect(prisma.sale.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: 'sale', businessId: 'salon' } })
  );
  const [email] = send.mock.calls[0];
  expect(email.to).toBe('booked@example.test');
  expect(email.subject).toBe('Your receipt from Sunset');
  expect(email.text).toContain('Sunset, Monday, December 28, 2026');
  expect(email.text).toContain(
    [
      'Cut: $50.00',
      'Shampoo × 2: $20.00',
      'GST 5%: $3.50',
      'Total (CAD): $73.50',
      '',
      'Rounded for cash: $0.02',
      'Paid with cash: $53.52',
      'Paid with e-transfer: $20.00',
      'Tip for Emma, card: $10.00',
      'Refunded with card: −$5.00',
    ].join('\n')
  );
  expect(email.text).toContain('Receipt 12\nGST 12345 6789 RT0001');
  expect(email.html).toContain('−$5.00');
  expect(email.html).toContain('call 204-555-0100');
});

it('goes where they ask instead', async () => {
  await sendReceipt('salon', 'sale', 'other@example.test');
  expect(send.mock.calls[0][0].to).toBe('other@example.test');
});

it.each([
  ['a sale of another salon’s', null, 'NOT_FOUND'],
  ['a voided sale', { ...sale, voidedAt: new Date() }, 'NOT_ALLOWED'],
  ['nobody', { ...sale, client: null, appointment: null }, 'NO_EMAIL'],
])('sends nothing for %s', async (_, found, type) => {
  asMock(prisma.sale.findFirst).mockResolvedValue(found);
  await expect(sendReceipt('salon', 'sale')).rejects.toMatchObject({ type });
  expect(send).not.toHaveBeenCalled();
});

it('says so when it didn’t go', async () => {
  send.mockResolvedValue({ success: false });
  await expect(sendReceipt('salon', 'sale')).rejects.toMatchObject({
    type: 'NOT_SENT',
  });
});
