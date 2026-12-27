/**
 * @jest-environment node
 */
import { readOutbox } from '@/lib/email/outbox';
import { salonRecipientsForBooking } from '@/lib/email/salon-recipients';
import { prisma } from '@/lib/prisma';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';

/**
 * A client booking through the public page emailed only the client. The salon
 * got a notification row that nobody sees unless they are already looking at
 * the dashboard — so "both parties are emailed" (CLAUDE.md's definition of
 * done) was half true.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    staff: { findFirst: jest.fn() },
    businessUser: { findMany: jest.fn() },
  },
}));

// Jest can't run its dynamic import of react-dom.
jest.mock('@react-email/render', () => ({
  render: async (email: React.ReactElement) =>
    jest.requireActual('react-dom/server').renderToStaticMarkup(email),
}));

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const STYLIST = 'clstaffaaaaaaaaaaaaaaaaaa';

describe('salonRecipientsForBooking', () => {
  afterEach(() => jest.clearAllMocks());

  it('emails the stylist booked and every owner', async () => {
    asMock(prisma.staff.findFirst).mockResolvedValue({
      displayName: 'Mike',
      user: { email: 'mike@salon.test' },
    });
    asMock(prisma.businessUser.findMany).mockResolvedValue([
      { user: { email: 'owner@salon.test', name: 'Sarah' } },
    ]);

    await expect(salonRecipientsForBooking(SALON, STYLIST)).resolves.toEqual([
      { email: 'mike@salon.test', name: 'Mike' },
      { email: 'owner@salon.test', name: 'Sarah' },
    ]);
  });

  it('emails an owner who is also the stylist once', async () => {
    asMock(prisma.staff.findFirst).mockResolvedValue({
      displayName: 'Sarah',
      user: { email: 'Owner@Salon.test' },
    });
    asMock(prisma.businessUser.findMany).mockResolvedValue([
      { user: { email: 'owner@salon.test', name: 'Sarah Jones' } },
    ]);

    await expect(salonRecipientsForBooking(SALON, STYLIST)).resolves.toEqual([
      { email: 'Owner@Salon.test', name: 'Sarah' },
    ]);
  });

  it('only looks inside the salon being booked', async () => {
    // The staff id comes from the public request body; one from another salon
    // must find nobody rather than email a stranger.
    asMock(prisma.staff.findFirst).mockResolvedValue(null);
    asMock(prisma.businessUser.findMany).mockResolvedValue([]);

    await expect(salonRecipientsForBooking(SALON, STYLIST)).resolves.toEqual(
      []
    );
    expect(asMock(prisma.staff.findFirst).mock.calls[0][0].where).toEqual({
      id: STYLIST,
      businessId: SALON,
    });
    expect(asMock(prisma.businessUser.findMany).mock.calls[0][0].where).toEqual(
      { businessId: SALON, role: 'OWNER' }
    );
  });
});

describe('emailService.sendSalonAlert', () => {
  let dir: string;
  const saved = { ...process.env };

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'lumina-salon-alert-'));
    process.env.EMAIL_TRANSPORT = 'outbox';
    process.env.EMAIL_OUTBOX_DIR = dir;
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.resetModules();
  });

  afterEach(async () => {
    process.env = { ...saved };
    jest.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  it('sends each person at the salon the booking, in salon time', async () => {
    // Fresh module so the lazily-built provider reads this test's outbox.
    const { emailService } = jest.requireActual<
      typeof import('@/lib/email/email-service')
    >('@/lib/email/email-service');

    const results = await emailService.sendSalonAlert(
      [
        { email: 'mike@salon.test', name: 'Mike' },
        { email: 'owner@salon.test', name: 'Sarah' },
      ],
      {
        businessId: SALON,
        businessName: 'Studio Nine',
        appointmentId: 'appt-1',
        confirmationNumber: 'LUM-1234',
        clientName: 'Ada Lovelace',
        clientEmail: 'ada@example.com',
        serviceName: 'Cut & Style',
        staffName: 'Mike',
        appointmentDate: 'Tuesday, October 20, 2026',
        appointmentTime: '10:00 AM PDT',
        price: 65,
        currency: 'GBP',
        viewLink:
          'https://app.test/dashboard/studio-nine/appointments/calendar',
      },
      'booked'
    );

    expect(results.map(result => result.success)).toEqual([true, true]);

    const emails = await readOutbox(dir);
    expect(emails.map(email => email.to).sort()).toEqual([
      'mike@salon.test',
      'owner@salon.test',
    ]);
    for (const email of emails) {
      expect(email.templateType).toBe('staff_booking_alert');
      expect(email.subject).toContain('Studio Nine');
      expect(email.metadata).toEqual({
        appointmentId: 'appt-1',
        confirmationNumber: 'LUM-1234',
      });
      expect(email.text).toContain('Ada Lovelace');
      expect(email.text).toContain('Cut & Style with Mike');
      expect(email.text).toContain('Tuesday, October 20, 2026');
      expect(email.text).toContain('10:00 AM PDT');
      expect(email.text).toContain('Price: £65');
    }
  });
});
