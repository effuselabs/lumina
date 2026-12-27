/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { emailService } from '@/lib/email/email-service';
import { prisma } from '@/lib/prisma';
import {
  cancelForClient,
  clientVisit,
  moveForClient,
  timesForClient,
} from '@/lib/services/client-visit';
import { timesToMove } from '@/lib/services/open-times';
import { cancelVisit, moveVisit } from '@/lib/services/visit-actions';

/**
 * What a client may do to their own visit (#84). The page hides what they
 * can't, and these hold the same line for anyone who skips the page.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    appointment: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn() },
    staffNotification: { create: jest.fn() },
    clientNotice: { deleteMany: jest.fn() },
  },
}));
jest.mock('@/lib/services/open-times', () => ({ timesToMove: jest.fn() }));
jest.mock('@/lib/services/visit-actions', () => ({
  VisitError: jest.requireActual('@/lib/services/visit-actions').VisitError,
  cancelVisit: jest.fn(),
  moveVisit: jest.fn(),
}));
jest.mock('@/lib/email/salon-recipients', () => ({
  salonRecipientsForBooking: jest.fn().mockResolvedValue([]),
}));
jest.mock('@/lib/email/email-service', () => ({
  emailService: {
    sendAppointmentMoved: jest.fn().mockResolvedValue({ success: true }),
    sendAppointmentCancelled: jest.fn().mockResolvedValue({ success: true }),
    sendSalonAlert: jest.fn().mockResolvedValue([]),
  },
}));

const NOW = new Date('2026-12-07T18:00:00Z');
// Noon in Los Angeles on Wednesday, December 9.
const START = new Date('2026-12-09T20:00:00Z');
const FREE = new Date('2026-12-10T18:00:00Z');

const row = {
  id: 'visit',
  businessId: 'salon',
  staffId: 'mike',
  startTime: START,
  endTime: new Date('2026-12-09T20:45:00Z'),
  status: 'SCHEDULED',
  checkedInAt: null,
  totalPrice: '45.00',
  parts: [],
  staff: { displayName: 'Mike' },
  services: [{ id: 'line', serviceName: 'Cut', price: '45.00' }],
};
const salon = {
  isActive: true,
  timezone: 'America/Los_Angeles',
  bookingEnabled: true,
  onlineBooking: true,
  publicBookingConfig: {
    isEnabled: true,
    advanceBookingDays: 30,
    changeNoticeHours: 24 as number | null,
  },
};

function given(visit: object = {}, business: object = {}) {
  asMock(prisma.appointment.findUnique).mockResolvedValue({
    ...row,
    ...visit,
    business: { ...salon, ...business },
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.NEXTAUTH_SECRET = 'a-secret-for-this-test';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  given();
  asMock(timesToMove).mockResolvedValue([
    { startTime: FREE, endTime: new Date('2026-12-10T18:45:00Z') },
  ]);
  asMock(prisma.appointment.findUniqueOrThrow).mockResolvedValue({
    ...row,
    clientName: null,
    clientEmail: 'typed@example.com',
    clientPhone: null,
    notes: null,
    client: {
      firstName: 'Ada',
      lastName: 'Client',
      email: 'card@example.com',
      phone: null,
    },
    business: {
      name: 'Sunset',
      slug: 'sunset',
      timezone: salon.timezone,
      currency: 'CAD',
      publicBookingConfig: { changeNoticeHours: 24 },
    },
  });
});

const refused = (type: string) => expect.objectContaining({ type });

describe('what its page offers', () => {
  const kindOf = async () => (await clientVisit('visit', NOW))?.standing;

  it('changes, until the salon’s cut-off', async () => {
    expect(await kindOf()).toEqual({
      kind: 'open',
      canMove: true,
      until: new Date('2026-12-08T20:00:00Z'),
    });
  });

  it.each([
    ['late', { startTime: new Date('2026-12-08T17:00:00Z') }, {}, true],
    [
      'a salon that wants to be asked',
      {},
      {
        publicBookingConfig: {
          ...salon.publicBookingConfig,
          changeNoticeHours: null,
        },
      },
      false,
    ],
    [
      'a salon with no online settings',
      {},
      { publicBookingConfig: null },
      false,
    ],
  ])('a call to the salon: %s', async (_, visit, business, late) => {
    given(visit, business);
    expect(await kindOf()).toEqual({ kind: 'ask', late });
    await expect(cancelForClient('visit', NOW)).rejects.toEqual(
      refused('NOT_ALLOWED')
    );
    expect(cancelVisit).not.toHaveBeenCalled();
  });

  it.each([
    ['cancelled', { status: 'CANCELLED' }, 'cancelled'],
    ['finished', { status: 'COMPLETED' }, 'over'],
    ['missed', { status: 'NO_SHOW' }, 'over'],
    ['under way', { status: 'IN_PROGRESS' }, 'over'],
    ['checked in', { checkedInAt: NOW }, 'over'],
    ['begun', { startTime: NOW }, 'over'],
  ])('nothing for one that is %s', async (_, visit, kind) => {
    given(visit);
    expect(await kindOf()).toEqual({ kind });
    for (const change of [
      () => cancelForClient('visit', NOW),
      () => moveForClient('visit', FREE, NOW),
      () => timesForClient('visit', '2026-12-10', NOW),
    ]) {
      await expect(change()).rejects.toEqual(refused('FINISHED'));
    }
    expect(cancelVisit).not.toHaveBeenCalled();
    expect(moveVisit).not.toHaveBeenCalled();
  });

  it('nothing at all for a salon that has closed its account', async () => {
    given({}, { isActive: false });
    expect(await clientVisit('visit', NOW)).toBeNull();
    await expect(cancelForClient('visit', NOW)).rejects.toEqual(
      refused('NOT_FOUND')
    );
  });
});

describe('with online booking off', () => {
  beforeEach(() => given({}, { onlineBooking: false }));

  it('cancels, and does not move', async () => {
    await expect(moveForClient('visit', FREE, NOW)).rejects.toEqual(
      refused('NOT_ALLOWED')
    );
    await expect(timesForClient('visit', '2026-12-10', NOW)).rejects.toEqual(
      refused('NOT_ALLOWED')
    );
    await cancelForClient('visit', NOW);
    expect(cancelVisit).toHaveBeenCalled();
  });
});

describe('moving', () => {
  it('goes to a time on offer, with the same stylist', async () => {
    await expect(moveForClient('visit', FREE, NOW)).resolves.toEqual({
      emailed: true,
    });
    expect(moveVisit).toHaveBeenCalledWith({
      businessId: 'salon',
      appointmentId: 'visit',
      staffId: 'mike',
      date: '2026-12-10',
      time: '10:00',
      anyTime: false,
      now: NOW,
    });
  });

  it.each([
    ['a time that isn’t on offer', new Date('2026-12-10T18:15:00Z')],
    [
      'a day further out than the salon books',
      new Date('2027-03-10T18:00:00Z'),
    ],
  ])('refuses %s', async (_, startTime) => {
    asMock(timesToMove).mockResolvedValue(
      startTime.getUTCFullYear() === 2027
        ? [{ startTime, endTime: startTime }]
        : [{ startTime: FREE, endTime: FREE }]
    );
    await expect(moveForClient('visit', startTime, NOW)).rejects.toEqual(
      refused('SLOT_TAKEN')
    );
    expect(moveVisit).not.toHaveBeenCalled();
  });

  it('looks ahead for a day with times when this one has none', async () => {
    asMock(timesToMove).mockImplementation(async (_visit, date) =>
      date === '2026-12-12' ? [{ startTime: FREE, endTime: FREE }] : []
    );
    await expect(timesForClient('visit', '2026-12-10', NOW)).resolves.toEqual({
      times: [],
      nextDate: '2026-12-12',
    });
  });
});

describe('telling people', () => {
  it('emails the address given at booking, and notes it for the stylist', async () => {
    await cancelForClient('visit', NOW);
    expect(emailService.sendAppointmentCancelled).toHaveBeenCalledWith(
      expect.objectContaining({ customerEmail: 'typed@example.com' })
    );
    expect(prisma.staffNotification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        businessId: 'salon',
        staffId: 'mike',
        type: 'BOOKING_CANCELLED',
      }),
    });
    expect(emailService.sendSalonAlert).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ clientName: 'Ada Client' }),
      'cancelled'
    );
  });

  it('never makes a change that went through look as if it failed', async () => {
    asMock(emailService.sendAppointmentCancelled).mockRejectedValueOnce(
      new Error('down')
    );
    asMock(prisma.staffNotification.create).mockRejectedValueOnce(
      new Error('down')
    );
    await expect(cancelForClient('visit', NOW)).resolves.toEqual({
      emailed: false,
    });
  });
});
