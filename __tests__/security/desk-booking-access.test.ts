/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { GET as availability } from '@/app/api/businesses/[businessId]/desk/availability/route';
import { GET as clients } from '@/app/api/businesses/[businessId]/desk/clients/route';
import { GET, POST } from '@/app/api/businesses/[businessId]/desk/route';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import { bookVisit } from '@/lib/services/booking-engine';
import { NextRequest } from 'next/server';

/**
 * The desk booking API (#159) books for any client and any stylist, so who
 * may call it matters more than for most routes: only members of the salon,
 * and outside a stylist's hours only its owners and managers.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: {
    businessUser: { findUnique: jest.fn() },
    business: { findUniqueOrThrow: jest.fn() },
  },
}));
jest.mock('@/lib/services/booking-engine', () => ({
  ...jest.requireActual('@/lib/services/booking-engine'),
  bookVisit: jest.fn(),
}));
jest.mock('@/lib/services/booking-announcements', () => ({
  announceBooking: jest.fn(),
}));
jest.mock('@/lib/services/desk-booking', () => ({
  deskCatalogue: jest.fn().mockResolvedValue({}),
  deskSlots: jest.fn().mockResolvedValue([]),
  findDeskClients: jest.fn().mockResolvedValue([]),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const base = `http://localhost/api/businesses/${SALON}/desk`;
const params = { params: Promise.resolve({ businessId: SALON }) };

const booking = (anyTime: boolean, over = false) =>
  new NextRequest(base, {
    method: 'POST',
    body: JSON.stringify({
      serviceIds: ['clserviceaaaaaaaaaaaaaaaa'],
      staffId: 'clstylistaaaaaaaaaaaaaaaa',
      startTime: '2026-12-09T15:00:00.000Z',
      anyTime,
      over,
      client: { firstName: 'Ana', lastName: 'Ruiz', phone: '204 555 0100' },
    }),
  });

function member(role: 'OWNER' | 'MANAGER' | 'STAFF' | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'user-1', email: 'a@b.c' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
}

beforeEach(() => jest.clearAllMocks());

it('answers someone from another salon with 403 on every desk route', async () => {
  member(null);
  const responses = await Promise.all([
    GET(new NextRequest(base), params),
    POST(booking(false), params),
    availability(
      new NextRequest(
        `${base}/availability?serviceIds=clserviceaaaaaaaaaaaaaaaa&date=2026-12-09`
      ),
      params
    ),
    clients(new NextRequest(`${base}/clients?q=ana`), params),
  ]);

  expect(responses.map(response => response.status)).toEqual([
    403, 403, 403, 403,
  ]);
  expect(bookVisit).not.toHaveBeenCalled();
});

it('lets a stylist book inside hours, but not outside them or over a visit', async () => {
  member('STAFF');
  asMock(bookVisit).mockResolvedValue({
    appointment: {
      id: 'clappointment',
      startTime: new Date('2026-12-09T15:00:00Z'),
      endTime: new Date('2026-12-09T15:45:00Z'),
      confirmationNumber: 'X',
    },
    client: { id: 'c', isNew: true, firstName: 'Ana', lastName: 'Ruiz' },
    staff: { id: 's', displayName: 'Mike' },
    services: [],
    totalDuration: 45,
    totalPrice: 60,
  });

  expect((await POST(booking(false), params)).status).toBe(201);
  expect(bookVisit).toHaveBeenLastCalledWith(
    expect.objectContaining({ rules: 'desk', businessId: SALON })
  );

  asMock(bookVisit).mockClear();
  expect((await POST(booking(true), params)).status).toBe(403);
  expect((await POST(booking(false, true), params)).status).toBe(403);
  expect(bookVisit).not.toHaveBeenCalled();

  const times = await availability(
    new NextRequest(
      `${base}/availability?serviceIds=clserviceaaaaaaaaaaaaaaaa&date=2026-12-09&anyTime=true`
    ),
    params
  );
  expect(times.status).toBe(403);
});

it('lets a manager book outside hours', async () => {
  member('MANAGER');
  asMock(bookVisit).mockRejectedValue(new Error('stop here'));

  await POST(booking(true), params);

  expect(bookVisit).toHaveBeenCalledWith(
    expect.objectContaining({ rules: 'desk-any-time' })
  );
});

it('refuses a body that is not a booking', async () => {
  member('OWNER');
  const response = await POST(
    new NextRequest(base, { method: 'POST', body: '{"staffId":"x"}' }),
    params
  );
  expect(response.status).toBe(400);
  expect(bookVisit).not.toHaveBeenCalled();
});
