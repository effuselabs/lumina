import { type APIRequestContext, type Page } from '@playwright/test';
import { expect, newContext, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import {
  DEMO_EMMA_EMAIL,
  DEMO_OWNER_EMAIL,
  DEMO_PASSWORD,
} from '../prisma/demo-accounts';
import { signInAsOwner } from './support/sign-in';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';

/**
 * The front desk's booking API (#159) against the real database: it books on
 * the same engine as `/book`, under the desk's rules, through the same staff
 * lock. The booking sheet's own journey is in desk-booking.spec.ts.
 */

const prisma = new PrismaClient();
test.afterAll(() => prisma.$disconnect());

interface DeskSlot {
  startTime: string;
  staffId: string;
  inHours: boolean;
  taken: boolean;
}

async function signIn(page: Page, email = DEMO_OWNER_EMAIL) {
  if (email === DEMO_OWNER_EMAIL) return signInAsOwner(page);
  await page.goto('/auth/signin');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });
}

/**
 * A service only the desk can book: not offered online. (Turning a stylist's
 * online bookings off would show the same rule, but other specs book this
 * salon online at the same time.) Done by a stylist rostered on `date`: the
 * seed gives each stylist their own days, so a fixed stylist failed every
 * week on the weekday they had off.
 */
async function deskOnlyVisit(businessId: string, date: string) {
  const stylist = await prisma.staff.findFirstOrThrow({
    where: { businessId, isActive: true, ...rosteredOn(date) },
    orderBy: { displayName: 'desc' },
    select: { id: true },
  });
  const service =
    (await prisma.service.findFirst({
      where: { businessId, name: 'Phone-only consultation' },
      select: { id: true },
    })) ??
    (await prisma.service.create({
      data: {
        businessId,
        name: 'Phone-only consultation',
        duration: 30,
        price: 0,
        isOnline: false,
      },
      select: { id: true },
    }));
  await prisma.staffService.upsert({
    where: {
      staffId_serviceId: { staffId: stylist.id, serviceId: service.id },
    },
    create: { staffId: stylist.id, serviceId: service.id },
    update: {},
  });
  return { staffId: stylist.id, serviceId: service.id };
}

async function times(
  request: APIRequestContext,
  businessId: string,
  query: Record<string, string>
): Promise<DeskSlot[]> {
  const response = await request.get(
    `/api/businesses/${businessId}/desk/availability?${new URLSearchParams(query)}`
  );
  expect(response.status(), await response.text()).toBe(200);
  return (await response.json()).slots;
}

function book(
  request: APIRequestContext,
  businessId: string,
  data: Record<string, unknown>
) {
  return request.post(`/api/businesses/${businessId}/desk`, { data });
}

test.describe('desk booking API', () => {
  test('books a phone-in client inside hours, then refuses the same time again', async ({
    page,
  }) => {
    const business = await seededBusiness();
    await signIn(page);
    // Each project, and each test, its own day.
    const date = await nextOpenDate(business.id, 2 * projectIndex());
    const { staffId, serviceId } = await deskOnlyVisit(business.id, date);

    const slots = await times(page.request, business.id, {
      serviceIds: serviceId,
      staffId,
      date,
    });
    expect(slots.length).toBeGreaterThan(0);
    const slot = slots[Math.floor(slots.length / 2)];
    const stamp = Date.now();

    const first = await book(page.request, business.id, {
      serviceIds: [serviceId],
      staffId,
      startTime: slot.startTime,
      client: {
        firstName: 'Phone',
        lastName: `In ${stamp}`,
        phone: `204${String(stamp).slice(-7)}`,
      },
    });
    expect(first.status(), await first.text()).toBe(201);
    const booked = await first.json();

    const appointment = await prisma.appointment.findUniqueOrThrow({
      where: { id: booked.appointment.id },
      select: {
        businessId: true,
        staffId: true,
        startTime: true,
        clientId: true,
      },
    });
    expect(appointment).toMatchObject({ businessId: business.id, staffId });
    expect(appointment.startTime.toISOString()).toBe(slot.startTime);

    // The same time again, for the client just made: the lock says no.
    const again = await book(page.request, business.id, {
      serviceIds: [serviceId],
      staffId,
      startTime: slot.startTime,
      client: { clientId: appointment.clientId },
    });
    expect(again.status()).toBe(409);
    expect((await again.json()).error.type).toBe('BOOKING_CONFLICT');
  });

  test('lets the owner book outside hours, and only the owner', async ({
    page,
    browser,
  }) => {
    const business = await seededBusiness();
    await signIn(page);
    const date = await nextOpenDate(business.id, 2 * projectIndex() + 1);
    const { staffId, serviceId } = await deskOnlyVisit(business.id, date);

    const anyTime = await times(page.request, business.id, {
      serviceIds: serviceId,
      staffId,
      date,
      anyTime: 'true',
    });
    const early = anyTime.find(slot => !slot.inHours && !slot.taken);
    if (!early) throw new Error('No time outside the stylist’s hours');
    const client = {
      firstName: 'Early',
      lastName: `Bird ${Date.now()}`,
      phone: `431${String(Date.now()).slice(-7)}`,
    };

    // Without saying so, outside hours is refused.
    const refused = await book(page.request, business.id, {
      serviceIds: [serviceId],
      staffId,
      startTime: early.startTime,
      client,
    });
    expect(refused.status()).toBe(400);
    expect((await refused.json()).error.type).toBe('SLOT_UNAVAILABLE');

    // A stylist may not ask for it.
    const stylistContext = await newContext(browser);
    const stylist = await stylistContext.newPage();
    await signIn(stylist, DEMO_EMMA_EMAIL);
    const forbidden = await book(stylist.request, business.id, {
      serviceIds: [serviceId],
      staffId,
      startTime: early.startTime,
      anyTime: true,
      client,
    });
    expect(forbidden.status()).toBe(403);
    await stylistContext.close();

    // The owner may.
    const booked = await book(page.request, business.id, {
      serviceIds: [serviceId],
      staffId,
      startTime: early.startTime,
      anyTime: true,
      client,
    });
    expect(booked.status(), await booked.text()).toBe(201);

    // And over the visit just made, once they've said both (#274).
    const second = {
      serviceIds: [serviceId],
      staffId,
      startTime: early.startTime,
      anyTime: true,
      client,
    };
    const taken = await book(page.request, business.id, second);
    expect(taken.status()).toBe(409);
    const both = await book(page.request, business.id, {
      ...second,
      over: true,
    });
    expect(both.status(), await both.text()).toBe(201);
  });

  test('finds an existing client by name and by phone digits', async ({
    page,
  }) => {
    const business = await seededBusiness();
    await signIn(page);
    const someone = await prisma.client.findFirstOrThrow({
      where: { businessId: business.id, phone: { not: null } },
      select: { id: true, firstName: true, lastName: true, phone: true },
    });

    const search = async (q: string) => {
      const response = await page.request.get(
        `/api/businesses/${business.id}/desk/clients?${new URLSearchParams({ q })}`
      );
      expect(response.status()).toBe(200);
      return ((await response.json()).clients as { id: string }[]).map(
        client => client.id
      );
    };

    expect(
      await search(
        `${someone.firstName.slice(0, 3)} ${someone.lastName.slice(0, 2)}`
      )
    ).toContain(someone.id);
    expect(
      await search((someone.phone ?? '').replace(/\D/g, '').slice(-4))
    ).toContain(someone.id);
  });
});

test('the public booking API refuses a time outside the stylist’s hours', async ({
  playwright,
}) => {
  // A client of its own. The public booking limit is five attempts in five
  // minutes per address and browser, and every spec on this project shares
  // one browser: once the suite stopped waiting on the dev server, the
  // bookings before this one used up the allowance and it was refused with
  // 429 before the hours were ever checked.
  const request = await playwright.request.newContext({
    baseURL: test.info().project.use.baseURL,
    userAgent: `outside-hours-${Date.now()}`,
  });
  const business = await seededBusiness();
  const offered = await prisma.staffService.findFirstOrThrow({
    where: {
      staff: {
        businessId: business.id,
        isActive: true,
        acceptsOnlineBookings: true,
      },
      service: { isActive: true, isOnline: true },
    },
    select: {
      staffId: true,
      customPrice: true,
      service: { select: { id: true, duration: true, price: true } },
    },
  });
  const date = await nextOpenDate(business.id);
  // 03:00 at the salon: nobody works then, but the route used to book it.
  const startTime = await prisma.$queryRaw<{ at: Date }[]>`
    SELECT (${date}::date + time '03:00') AT TIME ZONE ${business.timezone} AS at`;

  const token = (
    await request.get(`/api/public/booking/${business.id}/csrf-token`)
  ).headers()['x-csrf-token'];
  const response = await request.post(
    `/api/public/booking/${business.id}/book`,
    {
      headers: { 'x-csrf-token': token },
      data: {
        services: [offered.service.id],
        timeSlot: {
          startTime: startTime[0].at.toISOString(),
          endTime: new Date(
            startTime[0].at.getTime() + offered.service.duration * 60_000
          ).toISOString(),
          staffId: offered.staffId,
          totalDuration: offered.service.duration,
          totalPrice: Number(offered.customPrice ?? offered.service.price),
        },
        client: {
          firstName: 'Night',
          lastName: 'Owl',
          email: `night-${Date.now()}@example.test`,
          phone: `555${String(Date.now()).slice(-7)}`,
          marketingOptIn: false,
        },
      },
    }
  );

  expect(response.status()).toBe(400);
  expect((await response.json()).error.type).toBe('SLOT_UNAVAILABLE');
  await request.dispose();
});
