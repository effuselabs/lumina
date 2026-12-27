import { type APIRequestContext } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { signInAsOwner } from './support/sign-in';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';

/**
 * The calendar's API (#160) against the real database: a move goes through
 * the stylist's lock, so it cannot land on someone already booked; check-in,
 * cancel and their undos each change one thing. The calendar's own journey
 * is in calendar.spec.ts.
 */

const prisma = new PrismaClient();
// What these tests booked goes, or repeated local runs fill the day.
/** Only this worker's bookings: another may still be looking at its own. */
const made: string[] = [];
test.afterAll(async () => {
  await prisma.appointment.deleteMany({
    where: { id: { in: made } },
  });
  await prisma.$disconnect();
});

interface DaySlot {
  startTime: string;
}
interface Day {
  stylists: { id: string; windows: { start: number; end: number }[] }[];
  visits: {
    id: string;
    staffId: string;
    start: number;
    checkedInAt: string | null;
  }[];
}

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

async function day(
  request: APIRequestContext,
  businessId: string,
  date: string
) {
  const response = await request.get(
    `/api/businesses/${businessId}/desk/day?date=${date}`
  );
  expect(response.status(), await response.text()).toBe(200);
  return (await response.json()) as Day;
}

function act(
  request: APIRequestContext,
  businessId: string,
  appointmentId: string,
  data: Record<string, unknown>
) {
  return request.patch(
    `/api/businesses/${businessId}/desk/appointments/${appointmentId}`,
    { data }
  );
}

test('moves a visit through the lock, and checks in, cancels and undoes', async ({
  page,
}) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  // Clear of the days the booking specs use.
  const date = await nextOpenDate(business.id, 10 + projectIndex());

  // One stylist rostered that day, and one thing they do.
  const link = await prisma.staffService.findFirstOrThrow({
    where: {
      staff: {
        businessId: business.id,
        isActive: true,
        ...rosteredOn(date),
      },
    },
    orderBy: { staffId: 'asc' },
    select: { staffId: true, serviceId: true },
  });
  const slots: DaySlot[] = (
    await (
      await page.request.get(
        `/api/businesses/${business.id}/desk/availability?${new URLSearchParams(
          { serviceIds: link.serviceId, staffId: link.staffId, date }
        )}`
      )
    ).json()
  ).slots;
  expect(slots.length).toBeGreaterThan(8);

  // Two visits for the same stylist, well apart.
  const stamp = Date.now();
  const booked: string[] = [];
  for (const slot of [slots[0], slots[slots.length - 1]]) {
    const response = await page.request.post(
      `/api/businesses/${business.id}/desk`,
      {
        data: {
          serviceIds: [link.serviceId],
          staffId: link.staffId,
          startTime: slot.startTime,
          client: {
            firstName: 'Calendar',
            lastName: `Move ${stamp}`,
            phone: `204${String(stamp).slice(-7)}`,
          },
        },
      }
    );
    expect(response.status(), await response.text()).toBe(201);
    const { id } = (await response.json()).appointment;
    booked.push(id);
    made.push(id);
  }
  const [first, second] = booked;

  const before = await day(page.request, business.id, date);
  const secondAt = before.visits.find(visit => visit.id === second)!.start;

  // Onto the other visit: the lock refuses, and nothing moves.
  const clash = await act(page.request, business.id, first, {
    action: 'move',
    staffId: link.staffId,
    date,
    time: clock(secondAt),
  });
  expect(clash.status()).toBe(409);
  expect((await clash.json()).error.type).toBe('SLOT_TAKEN');

  // To a free quarter hour in the middle of the day: it lands.
  const middle = slots[Math.floor(slots.length / 2)];
  const target = (await day(page.request, business.id, date)).visits.find(
    visit => visit.id === first
  )!;
  const middleAt =
    target.start +
    (new Date(middle.startTime).getTime() -
      new Date(slots[0].startTime).getTime()) /
      60000;
  const moved = await act(page.request, business.id, first, {
    action: 'move',
    staffId: link.staffId,
    date,
    time: clock(middleAt),
  });
  expect(moved.status(), await moved.text()).toBe(200);
  const row = await prisma.appointment.findUniqueOrThrow({
    where: { id: first },
    select: { startTime: true },
  });
  expect(row.startTime.toISOString()).toBe(middle.startTime);

  // Check in, and undo it.
  expect(
    (
      await act(page.request, business.id, first, { action: 'check-in' })
    ).status()
  ).toBe(200);
  let visit = (await day(page.request, business.id, date)).visits.find(
    candidate => candidate.id === first
  )!;
  expect(visit.checkedInAt).not.toBeNull();
  await act(page.request, business.id, first, { action: 'undo-check-in' });
  visit = (await day(page.request, business.id, date)).visits.find(
    candidate => candidate.id === first
  )!;
  expect(visit.checkedInAt).toBeNull();

  // Cancel: off the calendar. Undo: back where it was.
  expect(
    (
      await act(page.request, business.id, second, { action: 'cancel' })
    ).status()
  ).toBe(200);
  expect(
    (await day(page.request, business.id, date)).visits.some(
      candidate => candidate.id === second
    )
  ).toBe(false);
  expect(
    (
      await act(page.request, business.id, second, { action: 'reinstate' })
    ).status()
  ).toBe(200);
  expect(
    (await day(page.request, business.id, date)).visits.find(
      candidate => candidate.id === second
    )?.start
  ).toBe(secondAt);
});
