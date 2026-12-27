/**
 * `NextResponse` extends the Web `Response`, which jsdom does not provide.
 *
 * @jest-environment node
 */
import { PATCH } from '@/app/api/businesses/[businessId]/desk/appointments/[appointmentId]/route';
import { GET } from '@/app/api/businesses/[businessId]/desk/day/route';
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import { calendarDay } from '@/lib/services/calendar-day';
import { checkIn, moveVisit } from '@/lib/services/visit-actions';
import { NextRequest } from 'next/server';

/**
 * The calendar's API (#160) reads every client of the day and moves anyone's
 * visit, so only members of the salon may call it, and only owners and
 * managers may move a visit outside a stylist's hours.
 */

jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('@/lib/prisma', () => ({
  prisma: { businessUser: { findUnique: jest.fn() } },
}));
jest.mock('@/lib/services/calendar-day', () => ({
  calendarDay: jest.fn().mockResolvedValue({}),
}));
jest.mock('@/lib/services/visit-actions', () => ({
  ...jest.requireActual('@/lib/services/visit-actions'),
  checkIn: jest.fn().mockResolvedValue({ checkedInAt: new Date() }),
  moveVisit: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { auth } = require('@/auth');

const SALON = 'clsalonaaaaaaaaaaaaaaaaaa';
const VISIT = 'clvisitaaaaaaaaaaaaaaaaaa';
const base = `http://localhost/api/businesses/${SALON}/desk`;
const dayParams = { params: Promise.resolve({ businessId: SALON }) };
const visitParams = {
  params: Promise.resolve({ businessId: SALON, appointmentId: VISIT }),
};

const patch = (body: unknown) =>
  PATCH(
    new NextRequest(`${base}/appointments/${VISIT}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
    visitParams
  );

const moveTo = (anyTime: boolean) => ({
  action: 'move',
  staffId: 'clemmaaaaaaaaaaaaaaaaaaaa',
  date: '2026-12-09',
  time: '13:00',
  anyTime,
});

function member(role: 'OWNER' | 'MANAGER' | 'STAFF' | null) {
  asMock(auth).mockResolvedValue({ user: { id: 'user-1' } });
  asMock(prisma.businessUser.findUnique).mockResolvedValue(
    role ? { role } : null
  );
}

beforeEach(() => jest.clearAllMocks());

it('answers someone from another salon with 403, and touches nothing', async () => {
  member(null);
  const responses = await Promise.all([
    GET(new NextRequest(`${base}/day?date=2026-12-09`), dayParams),
    patch({ action: 'check-in' }),
    patch(moveTo(false)),
  ]);
  expect(responses.map(response => response.status)).toEqual([403, 403, 403]);
  expect(calendarDay).not.toHaveBeenCalled();
  expect(checkIn).not.toHaveBeenCalled();
  expect(moveVisit).not.toHaveBeenCalled();
});

it('reads the day for the salon the caller belongs to', async () => {
  member('STAFF');
  const response = await GET(
    new NextRequest(`${base}/day?date=2026-12-09`),
    dayParams
  );
  expect(response.status).toBe(200);
  expect(calendarDay).toHaveBeenCalledWith(
    SALON,
    '2026-12-09',
    expect.objectContaining({ role: 'STAFF' })
  );
});

it('sends a shared front-desk device clients by first name and initial, and not why someone is away or their health (#163, #270, #283)', async () => {
  member('STAFF');
  const visit = {
    id: 'v1',
    health: 'Allergic to PPD',
    client: {
      id: 'c1',
      firstName: 'Amber',
      lastName: 'Martinez',
      name: 'Amber Martinez',
      phone: '(555) 123-4567',
      email: null,
    },
  };
  asMock(calendarDay).mockResolvedValue({
    away: [{ id: 'a1', kind: 'SICK', note: 'Flu' }],
    visits: [visit],
  });

  const read = async (cookie?: string) =>
    (
      await GET(
        new NextRequest(`${base}/day?date=2026-12-09`, {
          headers: cookie ? { cookie } : {},
        }),
        dayParams
      )
    ).json();

  expect((await read()).visits[0].client.name).toBe('Amber Martinez');
  const shared = await read('lumina-shared-device=1');
  expect(shared.visits[0].client).toMatchObject({
    name: 'Amber M.',
    lastName: 'M.',
  });
  expect(shared.away).toEqual([{ id: 'a1', kind: null, note: null }]);
  expect(JSON.stringify(shared)).not.toMatch(/Martinez|SICK|Flu|PPD/);
});

it('lets a stylist move a visit inside hours, but not outside them', async () => {
  member('STAFF');
  asMock(moveVisit).mockResolvedValue({
    from: { staffId: 's', startTime: new Date() },
    to: { staffId: 's', startTime: new Date(), endTime: new Date() },
  });
  expect((await patch(moveTo(false))).status).toBe(200);
  asMock(moveVisit).mockClear();
  expect((await patch(moveTo(true))).status).toBe(403);
  expect((await patch({ ...moveTo(false), over: true })).status).toBe(403);
  expect(moveVisit).not.toHaveBeenCalled();
});

it('refuses a time off the quarter hour, and anything that is not an action', async () => {
  member('OWNER');
  expect((await patch({ ...moveTo(false), time: '13:07' })).status).toBe(400);
  expect((await patch({ action: 'delete' })).status).toBe(400);
  expect(moveVisit).not.toHaveBeenCalled();
});
