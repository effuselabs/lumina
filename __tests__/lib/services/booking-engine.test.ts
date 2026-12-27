/**
 * @jest-environment node
 */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import {
  BookingError,
  BookingErrorType,
  type BookingRules,
  type VisitRequest,
  bookVisit,
  canBookAnyTime,
  earliestStart,
} from '@/lib/services/booking-engine';
import { ClientService } from '@/lib/services/client-service';
import { claimSlot } from '@/lib/services/staff-schedule-lock';
import { workingDay } from '@/lib/services/working-day';

/**
 * The booking engine is the one write path for `/book` and the desk (#159).
 * These pin down where the two sets of rules differ, and that both end in the
 * same locked write.
 */

jest.mock('@/lib/prisma', () => ({
  prisma: {
    business: { findUnique: jest.fn() },
    service: { findMany: jest.fn() },
    client: { findFirst: jest.fn() },
    appointment: { create: jest.fn(), findFirst: jest.fn() },
    appointmentPart: { findFirst: jest.fn() },
    appointmentService: { create: jest.fn() },
    $transaction: jest.fn(),
  },
}));
jest.mock('@/lib/services/working-day', () => ({ workingDay: jest.fn() }));
jest.mock('@/lib/services/open-times', () => ({
  timesNear: jest.fn().mockResolvedValue([]),
}));
jest.mock('@/lib/services/client-service', () => ({
  ClientService: { findOrCreateForBooking: jest.fn() },
}));
jest.mock('@/lib/services/staff-schedule-lock', () => ({
  claimSlot: jest.fn(),
  hasOverlappingAppointment: jest.fn().mockResolvedValue(false),
}));

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const STYLIST = 'clstylistaaaaaaaaaaaaaaaa';
const CUT = 'clcutaaaaaaaaaaaaaaaaaaaa';
const COLOUR = 'clcolouraaaaaaaaaaaaaaaaa';
const NOW = new Date('2026-12-08T15:07:00Z');
const START = new Date('2026-12-09T15:00:00Z');

const service = (id: string, duration: number, price: number) => ({
  id,
  name: id === CUT ? 'Cut' : 'Colour',
  duration,
  price,
  staff: [
    {
      staffId: STYLIST,
      customPrice: null,
      staff: { id: STYLIST, displayName: 'Mike', title: null },
    },
  ],
});

function request(overrides: Partial<VisitRequest> = {}): VisitRequest {
  return {
    businessId: SALON,
    rules: 'desk',
    serviceIds: [CUT],
    staffId: STYLIST,
    startTime: START,
    client: { firstName: 'Ana', lastName: 'Ruiz', phone: '204 555 0100' },
    now: NOW,
    ...overrides,
  };
}

/** Mike works these minutes of the day; START is 10:00 there. */
const works = (...windows: { start: number; end: number }[]) =>
  asMock(workingDay).mockResolvedValue({
    salon: { start: 540, end: 1080 },
    stylists: new Map([[STYLIST, windows]]),
  });

async function failure(promise: Promise<unknown>): Promise<BookingError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof BookingError) return error;
    throw error;
  }
  throw new Error('Expected the booking to fail');
}

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.business.findUnique).mockResolvedValue({
    id: SALON,
    name: 'Studio',
    slug: 'studio',
    email: null,
    phone: null,
    address: null,
    timezone: 'America/Winnipeg',
    currency: 'CAD',
    bookingEnabled: true,
    onlineBooking: false,
    publicBookingConfig: { minimumNoticeHours: 2 },
  });
  asMock(prisma.service.findMany).mockResolvedValue([service(CUT, 45, 60)]);
  works({ start: 540, end: 1020 });
  asMock(ClientService.findOrCreateForBooking).mockResolvedValue({
    client: { id: 'clclient' },
    created: true,
  });
  asMock(claimSlot).mockResolvedValue(true);
  asMock(prisma.$transaction).mockImplementation(async write => write(prisma));
  asMock(prisma.appointment.create).mockImplementation(async ({ data }) => ({
    id: 'clappointment',
    startTime: data.startTime,
    endTime: data.endTime,
  }));
});

describe('the rules', () => {
  it('online needs the salon to take online bookings; the desk does not', async () => {
    const online = await failure(bookVisit(request({ rules: 'online' })));
    expect(online.type).toBe(BookingErrorType.BUSINESS_INACTIVE);

    await expect(bookVisit(request({ rules: 'desk' }))).resolves.toBeDefined();
  });

  it.each<[BookingRules, boolean]>([
    ['online', true],
    ['desk', false],
    ['desk-any-time', false],
  ])(
    '%s asks only for services and stylists offered online: %s',
    async (rules, onlineOnly) => {
      asMock(prisma.business.findUnique).mockResolvedValue({
        ...(await prisma.business.findUnique({ where: { id: SALON } })),
        onlineBooking: true,
      });
      await bookVisit(
        request({ rules, startTime: new Date('2026-12-09T15:00:00Z') })
      );

      const where = asMock(prisma.service.findMany).mock.calls[0][0];
      expect('isOnline' in where.where).toBe(onlineOnly);
      expect('acceptsOnlineBookings' in where.include.staff.where.staff).toBe(
        onlineOnly
      );
    }
  );

  it('holds online bookings to the salon’s notice, and the desk to the current quarter hour', () => {
    expect(earliestStart('online', NOW, 2)).toEqual(
      new Date('2026-12-08T17:07:00Z')
    );
    // A walk-in at 9:07 can still have the 9:00 row.
    expect(earliestStart('desk', NOW, 2)).toEqual(
      new Date('2026-12-08T15:00:00Z')
    );
  });

  it('refuses a time that has gone, under every rule', async () => {
    for (const rules of ['desk', 'desk-any-time'] as const) {
      const error = await failure(
        bookVisit(
          request({ rules, startTime: new Date('2026-12-08T14:45:00Z') })
        )
      );
      expect(error.type).toBe(BookingErrorType.SLOT_UNAVAILABLE);
    }
  });

  it('books a desk visit that starts in the current quarter hour', async () => {
    const now = new Date('2026-12-08T15:00:00Z');
    await expect(bookVisit(request({ startTime: now }))).resolves.toBeDefined();
  });
});

describe('hours', () => {
  it('refuses a time outside the stylist’s hours, online and at the desk', async () => {
    works();

    const error = await failure(bookVisit(request()));
    expect(error.type).toBe(BookingErrorType.SLOT_UNAVAILABLE);
    expect(error.userMessage).toBe(
      'Mike isn’t working then. Choose one of the times shown.'
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('lets desk-any-time book outside hours, still under the lock', async () => {
    works();

    await bookVisit(request({ rules: 'desk-any-time' }));

    expect(workingDay).not.toHaveBeenCalled();
    expect(claimSlot).toHaveBeenCalledWith(prisma, {
      businessId: SALON,
      parts: [
        {
          staffId: STYLIST,
          startTime: START,
          endTime: new Date('2026-12-09T15:45:00Z'),
        },
      ],
      over: false,
    });
  });

  it('books over someone when the desk asks, and never online (#274)', async () => {
    const asked = { businessId: SALON, over: true };

    await bookVisit(request({ rules: 'desk-any-time', over: true }));
    expect(claimSlot).toHaveBeenLastCalledWith(
      prisma,
      expect.objectContaining(asked)
    );
    const salon = await prisma.business.findUnique({ where: { id: SALON } });
    asMock(prisma.business.findUnique).mockResolvedValue({
      ...salon,
      onlineBooking: true,
    });
    await bookVisit(request({ rules: 'online', over: true }));
    expect(claimSlot).toHaveBeenLastCalledWith(
      prisma,
      expect.objectContaining({ ...asked, over: false })
    );
  });

  it('is asked for the salon’s day and the visit’s whole length', async () => {
    // 9:00 to 11:15: the cut fits at 10:00, the two together don't.
    works({ start: 540, end: 675 });
    await expect(bookVisit(request())).resolves.toBeDefined();

    asMock(prisma.service.findMany).mockResolvedValue([
      service(CUT, 45, 60),
      service(COLOUR, 90, 120),
    ]);
    const error = await failure(
      bookVisit(request({ serviceIds: [CUT, COLOUR] }))
    );
    expect(error.type).toBe(BookingErrorType.SLOT_UNAVAILABLE);
    expect(workingDay).toHaveBeenCalledWith(SALON, '2026-12-09', [STYLIST]);
  });

  it('refuses a minute that isn’t one of the times offered', async () => {
    const error = await failure(
      bookVisit(request({ startTime: new Date('2026-12-09T15:07:00Z') }))
    );
    expect(error.type).toBe(BookingErrorType.SLOT_UNAVAILABLE);
  });
});

describe('the write', () => {
  it('ends the visit when its services end, whatever was sent', async () => {
    asMock(prisma.service.findMany).mockResolvedValue([
      service(COLOUR, 90, 120),
      service(CUT, 45, 60),
    ]);

    const visit = await bookVisit(request({ serviceIds: [CUT, COLOUR] }));

    expect(visit.appointment.endTime).toEqual(new Date('2026-12-09T17:15:00Z'));
    expect(visit.totalPrice).toBe(180);
    // In the order asked for, each starting where the last ended.
    const created = asMock(prisma.appointmentService.create).mock.calls.map(
      ([{ data }]) => [data.serviceId, data.startOffset]
    );
    expect(created).toEqual([
      [CUT, 0],
      [COLOUR, 45],
    ]);
  });

  it('books at the price the client was shown, or says what it is now (#222)', async () => {
    const own = service(CUT, 45, 60);
    asMock(prisma.service.findMany).mockResolvedValue([
      { ...own, staff: [{ ...own.staff[0], customPrice: '72.50' }] },
    ]);

    const error = await failure(bookVisit(request({ price: 60 })));
    expect(error.type).toBe(BookingErrorType.PRICE_CHANGED);
    expect(error.price).toBe(72.5);
    expect(error.userMessage).toContain('$72.50');
    expect(prisma.appointment.create).not.toHaveBeenCalled();

    const visit = await bookVisit(request({ price: 72.5 }));
    expect(visit.totalPrice).toBe(72.5);
  });

  it('answers a lost race with the slot taken, and writes nothing', async () => {
    asMock(claimSlot).mockResolvedValue(false);

    const error = await failure(bookVisit(request()));

    expect(error.type).toBe(BookingErrorType.BOOKING_CONFLICT);
    expect(prisma.appointment.create).not.toHaveBeenCalled();
  });

  it('books a walk-in under their name, with no client record (#272)', async () => {
    const visit = await bookVisit(
      request({ client: { firstName: 'Ana ', lastName: '' } })
    );

    expect(ClientService.findOrCreateForBooking).not.toHaveBeenCalled();
    expect(visit.client).toMatchObject({ id: null, isNew: false });
    expect(asMock(prisma.appointment.create).mock.calls[0][0].data).toEqual(
      expect.objectContaining({ clientId: null, clientName: 'Ana' })
    );
  });

  it('rebooks whoever the visit was for, on whoever’s card it was (#273)', async () => {
    asMock(prisma.appointment.findFirst).mockResolvedValueOnce({
      clientId: 'clana',
      clientName: 'Ben Ruiz',
      clientEmail: null,
      clientPhone: '204 555 0100',
      client: {
        firstName: 'Ana',
        lastName: 'Ruiz',
        email: 'ana@example.com',
        phone: '+12045550100',
      },
    });

    await bookVisit(request({ client: { sameAs: 'clvisit' } }));

    expect(asMock(prisma.appointment.findFirst).mock.calls[0][0].where).toEqual(
      { id: 'clvisit', businessId: SALON }
    );
    expect(asMock(prisma.appointment.create).mock.calls[0][0].data).toEqual(
      expect.objectContaining({
        clientId: 'clana',
        clientName: 'Ben Ruiz',
        clientEmail: 'ana@example.com',
      })
    );
  });

  it('rebooks a visit only from this salon', async () => {
    asMock(prisma.appointment.findFirst).mockResolvedValueOnce(null);
    const error = await failure(
      bookVisit(request({ client: { sameAs: 'clvisit' } }))
    );
    expect(error.type).toBe(BookingErrorType.CLIENT_NOT_FOUND);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('books an existing client only from this salon', async () => {
    asMock(prisma.client.findFirst).mockResolvedValue(null);

    const error = await failure(
      bookVisit(request({ client: { clientId: 'clotherclientaaaaaaaaaaaa' } }))
    );

    expect(error.type).toBe(BookingErrorType.CLIENT_NOT_FOUND);
    expect(prisma.client.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'clotherclientaaaaaaaaaaaa', businessId: SALON },
      })
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('canBookAnyTime', () => {
  it('is for owners and managers', () => {
    expect(['OWNER', 'MANAGER', 'STAFF'].map(canBookAnyTime)).toEqual([
      true,
      true,
      false,
    ]);
  });
});
