/**
 * @jest-environment node
 */
import { notificationService } from '@/lib/email/notification-service';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';

/**
 * The queued emails told every client to cancel "at least 24 hours in
 * advance", put a dollar sign on every price, and gave times on the server's
 * clock (#249). Nothing sends the queue yet (#195); it has to be right first.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    business: { findUnique: jest.fn() },
    appointment: { findUnique: jest.fn() },
    emailPreference: { findUnique: jest.fn() },
    emailQueue: { create: jest.fn() },
    communicationHistory: { create: jest.fn() },
  },
}));

const SALON = 'salon-1';

const booked = (business: object = {}) => {
  // The salon's own times: 2–3 PM in Winnipeg, which is UTC−5.
  const startTime = new Date(Date.now() + 86_400_000);
  startTime.setUTCHours(19, 0, 0, 0);
  asMock(prisma.appointment.findUnique).mockResolvedValue({
    id: 'appointment-1',
    businessId: SALON,
    clientId: 'client-1',
    staffId: 'staff-1',
    status: 'SCHEDULED',
    startTime,
    endTime: new Date(startTime.getTime() + 3_600_000),
    totalPrice: { toNumber: () => 45 },
    client: { firstName: 'Ada', lastName: 'Client', email: 'ada@example.com' },
    staff: { displayName: 'Sam' },
    services: [
      { serviceName: 'Cut', duration: 60, price: { toNumber: () => 45 } },
    ],
    business: {
      id: SALON,
      name: 'Sunset Salon',
      timezone: 'America/Winnipeg',
      currency: 'GBP',
      cancellationPolicy: null,
      noShowPolicy: null,
      preparationInstructions: null,
      logo: null,
      primaryColor: null,
      ...business,
    },
  });
};

const queued = () => asMock(prisma.emailQueue.create).mock.calls[0][0].data;

const send = {
  confirmation: () =>
    notificationService.sendBookingConfirmation('appointment-1', SALON),
  reminder: () =>
    notificationService.sendAppointmentReminder('appointment-1', SALON, '24h'),
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'log').mockImplementation(() => {});
  asMock(prisma.business.findUnique).mockResolvedValue({
    id: SALON,
    isActive: true,
  });
  asMock(prisma.emailPreference.findUnique).mockResolvedValue(null);
  asMock(prisma.emailQueue.create).mockResolvedValue({ id: 'queued-1' });
});

it("prices a confirmation in the salon's currency", async () => {
  booked();
  await expect(send.confirmation()).resolves.toMatchObject({ success: true });
  expect(queued().textContent).toContain('Price: £45\n');
  expect(queued().htmlContent).toContain('£45');
  expect(queued().textContent).not.toContain('$');
});

describe.each(['confirmation', 'reminder'] as const)('a queued %s', kind => {
  it('asks for nothing the salon has not', async () => {
    booked();
    await send[kind]();
    for (const body of [queued().textContent, queued().htmlContent]) {
      expect(body).not.toMatch(/24 hours|in advance|minutes early|medical/i);
    }
  });

  it("gives the salon's own policy, escaped in the HTML", async () => {
    booked({ cancellationPolicy: 'Under <2 days> costs half.' });
    await send[kind]();
    expect(queued().textContent).toContain('Under <2 days> costs half.');
    expect(queued().htmlContent).toContain('Under &lt;2 days&gt; costs half.');
  });

  it("gives the time on the salon's clock", async () => {
    booked();
    await send[kind]();
    expect(queued().textContent).toContain('Time: 2:00 PM – 3:00 PM');
  });
});
