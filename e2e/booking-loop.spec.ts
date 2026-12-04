import { type Locator, type Page, expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { DateTime } from 'luxon';
import {
  STEP_TRANSITION_TIMEOUT,
  chooseService,
  fillDetails,
  firstTime,
  selectOpenDate,
} from './support/booking-page';
import { waitForEmail } from './support/outbox';
import {
  bookableServiceOn,
  nextOpenDate,
  projectIndex,
  seededBusiness,
} from './support/seeded-business';
import { DEMO_OWNER_EMAIL, signInAsOwner } from './support/sign-in';

/**
 * THE DEFINITION OF DONE.
 *
 * A client finds a salon's public booking page, picks a service, picks a time,
 * enters their details, and books. The appointment lands in the database
 * against the right business, staff member and client.
 *
 * This spec is expected to FAIL when first written. That is its job: it
 * describes the product working, and each failure names the next thing to fix.
 * Nothing in this milestone is "done" until this passes.
 *
 * It runs against seeded data (`npm run db:seed`) rather than creating its own
 * salon, because owner onboarding is a separate flow with its own spec. What
 * this proves is the loop that earns money: a stranger can book an appointment.
 *
 * Both emails — the client's confirmation and the salon's new-booking alert —
 * are asserted through the test outbox (e2e/support/outbox.ts), never a real
 * inbox. Real delivery through Resend is checked on staging once the sending
 * domain is verified (#120).
 *
 * All four tests pass. The KNOWN FAILURES list that stood here — availability
 * hanging, and the UI test blocked behind it — is resolved; see the commits
 * on `fix/availability-recursion` and `fix/booking-client-and-confirm`.
 */

const prisma = new PrismaClient();

/**
 * Record what the browser saw, and attach it to the report if the test fails.
 *
 * Without this a CI-only failure gives you a timed-out locator and nothing
 * else — no console error, no failed request, no clue whether the booking POST
 * was even attempted. Diagnosing one cost several round trips through CI
 * guessing at browser differences. The listeners are cheap and the attachments
 * only appear on failure, so this stays on permanently.
 */
let reportBrowserActivity: (() => Promise<void>) | null = null;

function recordBrowserActivity(page: Page) {
  const consoleErrors: string[] = [];
  const failedResponses: string[] = [];

  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('pageerror', error => {
    consoleErrors.push(`[uncaught] ${error.message}`);
  });
  page.on('requestfailed', request => {
    failedResponses.push(
      `${request.method()} ${request.url()} — ${request.failure()?.errorText}`
    );
  });
  page.on('response', async response => {
    if (response.status() < 400) return;
    let body = '';
    try {
      body = (await response.text()).slice(0, 300);
    } catch {
      body = '<unreadable>';
    }
    failedResponses.push(
      `${response.status()} ${response.request().method()} ${response.url()} :: ${body}`
    );
  });

  reportBrowserActivity = async () => {
    if (test.info().status === test.info().expectedStatus) return;

    await test.info().attach('console-errors', {
      body: consoleErrors.join('\n') || '(none)',
      contentType: 'text/plain',
    });
    await test.info().attach('failed-requests', {
      body: failedResponses.join('\n') || '(none)',
      contentType: 'text/plain',
    });

    // Also to stdout: the CI log is what you read first, and artifacts need
    // downloading.
    console.log(
      '=== console errors ===\n' + (consoleErrors.join('\n') || '(none)')
    );
    console.log(
      '=== failed requests ===\n' + (failedResponses.join('\n') || '(none)')
    );
  };
}

test.afterEach(async () => {
  await reportBrowserActivity?.();
  reportBrowserActivity = null;
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe('booking loop', () => {
  test('the seeded salon has everything a booking needs', async () => {
    // Guards the spec below: if this fails, the fault is the seed, not the UI.
    // Business hours matter specifically — availability cannot be computed
    // without them, and they seeded zero rows for most of this project's life.
    const business = await seededBusiness();

    const [services, staff, hours] = await Promise.all([
      prisma.service.count({
        where: { businessId: business.id, isActive: true },
      }),
      prisma.staff.count({
        where: { businessId: business.id, isActive: true },
      }),
      prisma.businessHours.count({ where: { businessId: business.id } }),
    ]);

    expect(services, 'seeded active services').toBeGreaterThan(0);
    expect(staff, 'seeded active staff').toBeGreaterThan(0);
    expect(hours, 'seeded business hours').toBeGreaterThan(0);

    // Staging is seeded and the app emails stylists and clients, so a seeded
    // address must never be somebody's real inbox. The factory used to pick
    // gmail.com and hotmail.com. The fixed demo accounts are the one exception.
    const reserved = /@(example\.(com|net|org)|lumina-demo\.com)$/i;
    const [users, clients] = await Promise.all([
      prisma.user.findMany({
        where: {
          OR: [
            { businesses: { some: { businessId: business.id } } },
            { staffProfile: { businessId: business.id } },
          ],
        },
        select: { email: true },
      }),
      prisma.client.findMany({
        where: { businessId: business.id, email: { not: null } },
        select: { email: true },
      }),
    ]);
    const deliverable = [...users, ...clients]
      .map(row => row.email ?? '')
      .filter(email => !reserved.test(email))
      // Clients this suite books are on example.test, and may be mid-run.
      .filter(email => !email.endsWith('@example.test'));
    expect(
      deliverable,
      'seeded addresses that could reach a real inbox'
    ).toEqual([]);
  });

  test('public booking API exposes the salon and its services', async ({
    request,
  }) => {
    const business = await seededBusiness();

    const response = await request.get(`/api/public/booking/${business.id}`);

    expect(
      response.ok(),
      `GET /api/public/booking/${business.id} returned ${response.status()}`
    ).toBe(true);

    // Contract confirmed against the running route: this endpoint returns the
    // payload directly, NOT wrapped in { success, data }.
    const body = await response.json();
    expect(body.business?.name).toBe(business.name);
    expect(
      Array.isArray(body.services) && body.services.length,
      'services returned to the public booking page'
    ).toBeTruthy();
    expect(body.bookingConfig, 'booking configuration').toBeTruthy();
  });

  /**
   * Which open day this browser project books on.
   *
   * Chromium and Mobile Safari run the same spec. Both used to resolve the
   * same next open day and then click the first offered slot — the same staff
   * member at the same minute — so whichever booked second got a correct HTTP
   * 400 from the conflict check and failed. CI never saw it because
   * `workers: 1` lets availability recompute in between; locally, at
   * `workers: 2`, it reproduced about one run in six.
   *
   * Serialising the projects would also fix it, and would be the wrong fix:
   * running the two viewports concurrently is what makes them independent
   * checks rather than the same check twice.
   *
   * Derived from the position in `projects` rather than a hardcoded map, so a
   * third project gets its own day instead of silently sharing Chromium's.
   */
  const projectDayOffset = projectIndex;

  test('availability returns bookable slots for a service', async ({
    request,
  }) => {
    const business = await seededBusiness();

    // A week out, to sit clear of same-day lead-time rules — then forward to
    // the next day the salon is actually open. Resolved first, because which
    // service is bookable depends on which weekday this lands on.
    const dateString = await nextOpenDate(business.id);
    const dayOfWeek = new Date(`${dateString}T00:00:00Z`).getUTCDay();

    const service = await bookableServiceOn(business.id, dayOfWeek);

    // `duration` is required — omitting it returns a Zod VALIDATION_ERROR
    // ("Number must be greater than or equal to 1"), not an empty slot list.
    const response = await request.get(
      `/api/public/booking/${business.id}/availability` +
        `?date=${dateString}&serviceIds=${service.id}&duration=${service.duration}`,
      { timeout: 30_000 }
    );

    expect(
      response.ok(),
      `availability returned ${response.status()} for ${dateString}`
    ).toBe(true);

    // Contract confirmed against the running route: the key is
    // `availableSlots`, not `slots`.
    const body = await response.json();
    const slots = body.availableSlots ?? [];
    expect(
      Array.isArray(slots) && slots.length,
      `bookable slots on ${dateString} — zero usually means business hours ` +
        'or staff availability are not seeded'
    ).toBeTruthy();

    // Slots must be usable by the booking UI, which reads these fields.
    expect(slots[0]).toMatchObject({
      startTime: expect.any(String),
      endTime: expect.any(String),
      staffId: expect.any(String),
    });
  });

  /**
   * "Here are some other times" never worked: the booking page called
   * AlternativeSlotsService from the browser, which imports Prisma, and the
   * error was caught and swallowed on every run. The server now answers it in
   * the same response.
   */
  test('a closed day offers alternative times on open days', async ({
    request,
  }) => {
    const business = await seededBusiness();
    const hours = await prisma.businessHours.findMany({
      where: { businessId: business.id },
      select: { dayOfWeek: true, isClosed: true },
    });
    const open = new Set(
      hours.filter(day => !day.isClosed).map(day => day.dayOfWeek)
    );
    const closed = [0, 1, 2, 3, 4, 5, 6].filter(day => !open.has(day));
    test.skip(closed.length === 0, 'the seeded salon is open every day');

    // A week out, then forward to the first closed day.
    const target = new Date();
    target.setUTCDate(target.getUTCDate() + 7);
    while (open.has(target.getUTCDay())) {
      target.setUTCDate(target.getUTCDate() + 1);
    }
    const dateString = target.toISOString().slice(0, 10);

    // A service someone performs on the next open day, so there is something
    // to offer.
    const nextOpen = new Date(target);
    do nextOpen.setUTCDate(nextOpen.getUTCDate() + 1);
    while (!open.has(nextOpen.getUTCDay()));
    const service = await bookableServiceOn(business.id, nextOpen.getUTCDay());

    const response = await request.get(
      `/api/public/booking/${business.id}/availability` +
        `?date=${dateString}&serviceIds=${service.id}&duration=${service.duration}`,
      { timeout: 30_000 }
    );
    expect(response.ok(), `availability returned ${response.status()}`).toBe(
      true
    );
    const body = await response.json();

    expect(body.availableSlots, `${dateString} is a closed day`).toEqual([]);
    const alternatives: Array<{
      startTime: string;
      endTime: string;
      staffId: string;
    }> = body.alternatives ?? [];
    expect(
      alternatives.length,
      'a closed day comes with alternatives'
    ).toBeGreaterThan(0);

    for (const slot of alternatives) {
      expect(slot).toMatchObject({
        startTime: expect.any(String),
        endTime: expect.any(String),
        staffId: expect.any(String),
      });
      // The salon's calendar day, not the runner's: a day-early search
      // (UTC midnight read west of Greenwich) is the bug this guards.
      const salonDay = new Intl.DateTimeFormat('en-CA', {
        timeZone: business.timezone,
      }).format(new Date(slot.startTime));
      expect(salonDay > dateString, `${salonDay} is after ${dateString}`).toBe(
        true
      );
    }
  });

  /** The strip of days names each day in full: "Friday, December 11". */
  const dayName = (date: Date) =>
    date.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      timeZone: 'UTC',
    });

  /**
   * The salon's open weekdays, and the first day after a date that is open
   * (or, with `closed`, closed).
   */
  async function openDays(businessId: string) {
    const hours = await prisma.businessHours.findMany({
      where: { businessId },
      select: { dayOfWeek: true, isClosed: true },
    });
    const open = new Set(
      hours.filter(day => !day.isClosed).map(day => day.dayOfWeek)
    );
    const after = (from: Date, closed = false) => {
      const day = new Date(from);
      do day.setUTCDate(day.getUTCDate() + 1);
      while (open.has(day.getUTCDay()) === closed);
      return day;
    };
    return { open, after };
  }

  /**
   * A visitor whose first day has no times.
   *
   * The page opens on the salon's today. When that day has nothing free, it
   * moves to the next day that does, once, and says so; the client should
   * not have to hunt. The salon's today is the server's, so to make "today"
   * a closed day the first request is sent for a closed day a week out: the
   * answer is the server's own, only the day asked about differs.
   *
   * The old page parsed "2026-10-12" as UTC midnight, which in Los Angeles is
   * the evening before, and labelled the next day wrongly; the browser runs
   * in the salon's zone here so that would show.
   */
  test('a visitor whose first day has no times lands on the next day that does', async ({
    browser,
  }) => {
    test.setTimeout(90_000);
    const business = await seededBusiness();
    const { open, after } = await openDays(business.id);
    test.skip(open.size === 7, 'the seeded salon is open every day');

    const weekOut = new Date();
    weekOut.setUTCDate(weekOut.getUTCDate() + 6);
    const closed = after(weekOut, true);
    const nextOpen = after(closed);
    const later = after(nextOpen);
    const service = await bookableServiceOn(business.id, nextOpen.getUTCDay());

    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      timezoneId: business.timezone,
    });
    try {
      const page = await context.newPage();
      recordBrowserActivity(page);
      // Asked about the day the page opens on (or, later, `later`), the
      // server is asked about the closed day instead. Every such request,
      // not only the first: React's development double render sends two.
      const asClosed = new Set<string>();
      await page.route('**/availability?**', async route => {
        const url = new URL(route.request().url());
        const day = url.searchParams.get('date') ?? '';
        if (asClosed.size === 0) asClosed.add(day);
        if (!asClosed.has(day)) return route.continue();
        url.searchParams.set('date', closed.toISOString().slice(0, 10));
        await route.continue({ url: url.toString() });
      });

      await page.goto(`/book/${business.id}`);
      await chooseService(page, service.name);

      // No day tapped: the page moved on by itself, and said so.
      await expect(
        page.getByRole('status').filter({ hasText: dayName(nextOpen) })
      ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
      await expect(
        page.getByRole('button', { name: dayName(nextOpen), exact: true })
      ).toHaveAttribute('aria-pressed', 'true');
      const times = page.getByRole('button', {
        name: /^\d{1,2}:\d{2}\s(AM|PM)$/,
      });
      await expect(times.first()).toBeVisible();
      // Every time shows its whole label (#90).
      expect(await clippedButtons(times), 'clipped time buttons').toEqual([]);

      // A day the client picks themselves, with no times, offers others,
      // and stays put: the page moves on only once, on arrival.
      asClosed.add(later.toISOString().slice(0, 10));
      await page
        .getByRole('button', { name: dayName(later), exact: true })
        .click();
      await expect(
        page.getByText(`No times on ${dayName(later)}.`)
      ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
      const alternatives = page.getByRole('button', { name: / with /i });
      await expect(alternatives.first()).toBeVisible();
      expect(
        await clippedButtons(alternatives),
        'clipped alternative-time tiles'
      ).toEqual([]);
      await expect(
        page.getByRole('button', { name: dayName(later), exact: true })
      ).toHaveAttribute('aria-pressed', 'true');
    } finally {
      await context.close();
    }
  });

  /**
   * A late answer for a day the client has left (#92).
   *
   * The first answer, for the day the page opened on, is held back while the
   * client taps another day, as a slow network delivers it. It must not be
   * drawn over the day they chose, nor move them on from it.
   */
  test('a late answer for a day the client has left is never drawn', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    recordBrowserActivity(page);
    const business = await seededBusiness();
    const { after } = await openDays(business.id);
    const weekOut = new Date();
    weekOut.setUTCDate(weekOut.getUTCDate() + 6);
    const chosen = after(weekOut);
    const service = await bookableServiceOn(business.id, chosen.getUTCDay());

    // Every request for the day the page opens on is held back (React's
    // development double render sends two).
    let opening: string | undefined;
    await page.route('**/availability?**', async route => {
      const day = new URL(route.request().url()).searchParams.get('date');
      opening ??= day ?? undefined;
      if (day === opening) {
        await new Promise(resolve => setTimeout(resolve, 1_500));
      }
      await route.continue().catch(() => {});
    });
    // Whether the empty state is ever drawn, however briefly.
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { __emptyStates: string[] }).__emptyStates = seen;
      new MutationObserver(() => {
        const match = /No times on ([^.]+)\./.exec(
          document.body?.innerText ?? ''
        );
        if (match && !seen.includes(match[1])) seen.push(match[1]);
      }).observe(document, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });

    await page.goto(`/book/${business.id}`);
    await chooseService(page, service.name);
    const day = page.getByRole('button', {
      name: dayName(chosen),
      exact: true,
    });
    await day.click();

    await expect(firstTime(page)).toBeVisible({
      timeout: STEP_TRANSITION_TIMEOUT,
    });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);
    await expect(day).toHaveAttribute('aria-pressed', 'true');
    await expect(firstTime(page)).toBeVisible();
    await expect(page.getByText(/Showing .*, the next day/)).toHaveCount(0);
    const emptyStates = await page.evaluate(
      () => (window as unknown as { __emptyStates: string[] }).__emptyStates
    );
    expect(
      emptyStates.filter(name => name === dayName(chosen)),
      'the chosen day was never shown as empty'
    ).toEqual([]);
  });

  /** The labels of buttons whose content overflows their own box. */
  async function clippedButtons(buttons: Locator): Promise<string[]> {
    return buttons.evaluateAll(elements =>
      elements
        .filter(
          element =>
            element.scrollHeight > element.clientHeight + 1 ||
            element.scrollWidth > element.clientWidth + 1
        )
        .map(element => element.textContent?.trim() ?? '')
    );
  }

  /**
   * Two clients pressing "Book" on the same slot at the same moment.
   *
   * The write checked for conflicts, then validated services, created the
   * client, and only then opened the transaction that inserts the appointment.
   * Every request in that gap passed the check, so all of them were booked
   * into one chair. Each request here has its own cookie jar and user agent,
   * so each is a separate client to the CSRF check and the rate limiter.
   */
  test('concurrent bookings of one slot book it once', async ({
    playwright,
    request,
  }) => {
    test.setTimeout(60_000);
    const business = await seededBusiness();

    // Open days no other test books on: the UI test takes the project's own
    // offset, so this one steps past every project's. Each run keeps the slot
    // it books, so a day earlier runs have filled moves on to the next.
    const projectCount = test.info().config.projects.length;
    type Slot = { startTime: string; endTime: string; staffId: string };
    let found: {
      slot: Slot;
      service: { id: string; duration: number };
    } | null = null;
    for (let step = 1; step <= 4 && !found; step += 1) {
      const date = await nextOpenDate(
        business.id,
        step * projectCount + projectDayOffset()
      );
      const candidate = await bookableServiceOn(
        business.id,
        new Date(`${date}T00:00:00Z`).getUTCDay()
      );
      const availability = await request.get(
        `/api/public/booking/${business.id}/availability` +
          `?date=${date}&serviceIds=${candidate.id}&duration=${candidate.duration}`,
        { timeout: 30_000 }
      );
      expect(availability.ok(), `availability on ${date}`).toBe(true);
      const slots: Slot[] = (await availability.json()).availableSlots ?? [];
      if (slots.length > 0) found = { slot: slots[0], service: candidate };
    }
    if (!found) throw new Error('No bookable slot on any unshared open day');
    const { slot, service } = found;

    const staffService = await prisma.staffService.findFirst({
      where: { staffId: slot.staffId, serviceId: service.id },
      select: { customPrice: true, service: { select: { price: true } } },
    });
    const price = Number(
      staffService?.customPrice ?? staffService?.service.price
    );

    const CLIENTS = 4;
    const stamp = Date.now();
    const contexts = await Promise.all(
      Array.from({ length: CLIENTS }, (_, n) =>
        playwright.request.newContext({
          baseURL: test.info().project.use.baseURL,
          userAgent: `concurrent-booking-${stamp}-${n}`,
        })
      )
    );

    try {
      const tokens = await Promise.all(
        contexts.map(async context => {
          const response = await context.get(
            `/api/public/booking/${business.id}/csrf-token`
          );
          expect(response.ok()).toBe(true);
          return response.headers()['x-csrf-token'];
        })
      );

      const responses = await Promise.all(
        contexts.map((context, n) =>
          context.post(`/api/public/booking/${business.id}/book`, {
            headers: { 'x-csrf-token': tokens[n] },
            timeout: 30_000,
            data: {
              services: [service.id],
              timeSlot: {
                startTime: slot.startTime,
                endTime: slot.endTime,
                staffId: slot.staffId,
                totalDuration: service.duration,
                totalPrice: price,
              },
              client: {
                firstName: 'Concurrent',
                lastName: 'Booking',
                email: `concurrent-${stamp}-${n}@example.test`,
                // Unique per client: `Client` is unique on (businessId, phone).
                phone: `556${String(stamp).slice(-6)}${n}`,
                isNewClient: true,
                marketingOptIn: false,
              },
            },
          })
        )
      );

      const outcomes = await Promise.all(
        responses.map(async response => ({
          status: response.status(),
          type: (await response.json()).error?.type as string | undefined,
        }))
      );
      expect(
        outcomes.filter(outcome => outcome.status === 201),
        JSON.stringify(outcomes)
      ).toHaveLength(1);
      for (const outcome of outcomes.filter(o => o.status !== 201)) {
        expect(outcome).toEqual({ status: 400, type: 'BOOKING_CONFLICT' });
      }

      const booked = await prisma.appointment.count({
        where: {
          businessId: business.id,
          staffId: slot.staffId,
          startTime: new Date(slot.startTime),
          status: { in: ['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS'] },
        },
      });
      expect(booked, 'appointments in the slot').toBe(1);
    } finally {
      await Promise.all(contexts.map(context => context.dispose()));
    }
  });

  /**
   * Two appointments moved into the same free hour at the same moment.
   *
   * `PUT /api/booking/[id]` checked for a clash, then updated in a separate
   * statement, so both moves passed the check and the stylist ended up with
   * two clients at once — the race the booking write had, on the reschedule
   * path. The appointments are written directly, far enough out that nothing
   * else books there, and removed afterwards.
   */
  test('concurrent reschedules into one slot move only one', async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const business = await seededBusiness();
    const staff = await prisma.staff.findFirst({
      where: { businessId: business.id, isActive: true },
      select: { id: true },
    });
    expect(staff, 'an active staff member').toBeTruthy();
    // Every real appointment has a service, and the route reads the first.
    const service = await prisma.service.findFirst({
      where: { businessId: business.id, isActive: true },
      select: { id: true, name: true },
    });
    expect(service, 'an active service').toBeTruthy();

    // A day per project, a year out: clear of every other test's bookings.
    const day = new Date();
    day.setUTCDate(day.getUTCDate() + 365 + projectDayOffset());
    const at = (hour: number) =>
      new Date(`${day.toISOString().slice(0, 10)}T${hour}:00:00.000Z`);

    const created = await Promise.all(
      [10, 11].map(hour =>
        prisma.appointment.create({
          data: {
            businessId: business.id,
            staffId: staff!.id,
            startTime: at(hour),
            endTime: at(hour + 1),
            totalDuration: 60,
            totalPrice: 50,
            clientName: 'Concurrent Reschedule',
            services: {
              create: {
                serviceId: service!.id,
                serviceName: service!.name,
                price: 50,
                duration: 60,
              },
            },
          },
          select: { id: true },
        })
      )
    );

    const ownerContext = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    try {
      const owner = await ownerContext.newPage();
      await signInAsOwner(owner);

      const responses = await Promise.all(
        created.map(({ id }) =>
          ownerContext.request.put(`/api/booking/${id}`, {
            data: {
              startTime: at(14).toISOString(),
              endTime: at(15).toISOString(),
            },
          })
        )
      );

      const statuses = responses.map(response => response.status()).sort();
      expect(
        statuses,
        'one move succeeds, the other finds the slot taken'
      ).toEqual([200, 409]);

      const inSlot = await prisma.appointment.count({
        where: { id: { in: created.map(({ id }) => id) }, startTime: at(14) },
      });
      expect(inSlot, 'appointments moved into the slot').toBe(1);
    } finally {
      await ownerContext.close();
      await prisma.appointment.deleteMany({
        where: { id: { in: created.map(({ id }) => id) } },
      });
    }
  });

  test('a client can book an appointment end to end', async ({
    page,
    browser,
  }) => {
    // Four steps, four page transitions, an availability computation and a
    // booking write. It runs in roughly 20s locally, which leaves no headroom
    // under the 30s default on a cold CI runner.
    test.setTimeout(120_000);
    recordBrowserActivity(page);

    const business = await seededBusiness();

    // The day first, because it decides which services are bookable. A
    // different open day per browser project, so the two do not compete for
    // the same slot when they run concurrently. See projectDayOffset.
    const bookingDate = await nextOpenDate(business.id, projectDayOffset());
    const service = await bookableServiceOn(
      business.id,
      new Date(`${bookingDate}T00:00:00Z`).getUTCDay()
    );

    // A unique client per run, so repeated runs never collide and the
    // assertion below cannot match an appointment from an earlier run.
    //
    // The name is letters-only and the phone is unique per run, both on
    // purpose. Names are validated against /^[a-zA-Z\s'-]+$/, so a timestamp in
    // the surname fails the form; and `Client` is unique on (businessId,
    // phone), so a shared number would resolve to a previous run's client.
    const stamp = Date.now();
    const uniqueSuffix = String(stamp).slice(-7);
    const client = {
      firstName: 'Booking',
      lastName: 'Loop',
      email: `booking-loop-${stamp}@example.test`,
      phone: `555${uniqueSuffix}`,
    };

    await page.goto(`/book/${business.id}`);
    await expect(
      page.getByRole('heading', { name: business.name })
    ).toBeVisible();

    // A service, a day, a time, the details, Book: the flow in its three
    // screens (#158). Each wait is explained in support/booking-page.ts.
    // By name, not "the first row": the first row is whichever service sorts
    // first, and it may have nobody working on bookingDate.
    await chooseService(page, service.name);
    // The strip opens on the salon's today, which may be a day it is closed.
    await selectOpenDate(page, bookingDate);
    const time = firstTime(page);
    await expect(time, 'at least one bookable time is offered').toBeVisible({
      timeout: 15_000,
    });
    const chosen = (await time.textContent())!.trim();
    await time.click();

    await expect(
      page.getByRole('heading', { name: 'Your details' })
    ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
    // The time the client tapped is the one the summary bar holds.
    await expect(page.getByText(new RegExp(`, ${chosen}$`))).toBeVisible();
    await fillDetails(page, client);
    // The bar's button is what creates the appointment: there is no review
    // screen after this one.
    await page.getByRole('button', { name: 'Book appointment' }).click();

    // Matched on the ticket's heading, not on "booked" anywhere: the bar's
    // button reads "Book appointment" while the POST is in flight.
    await expect(
      page.getByRole('heading', { name: 'You’re booked' }),
      'the client is shown the ticket'
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByText('Confirmation', { exact: true }),
      'the ticket carries the number the server generated'
    ).toBeVisible();

    // Persisted, scoped to the right tenant, and linked to the right client.
    // The UI saying "confirmed" is not the same as the booking existing.
    const appointment = await prisma.appointment.findFirst({
      where: {
        businessId: business.id,
        client: { email: client.email },
      },
      include: { client: true, staff: true, services: true },
    });

    expect(
      appointment,
      'the appointment was written to the database for this business'
    ).toBeTruthy();
    expect(appointment!.staffId, 'assigned to a staff member').toBeTruthy();
    expect(
      appointment!.services.length,
      'has at least one service'
    ).toBeGreaterThan(0);
    expect(appointment!.totalDuration, 'has a duration').toBeGreaterThan(0);
    expect(appointment!.client?.email).toBe(client.email);

    /*
     * Both parties are emailed — the clause of the definition of done that
     * nothing checked, because the only way to check was a real inbox (#165).
     * Times are asserted in the salon's zone: the server runs in Halifax and
     * the salon is in Los Angeles, so a server-zone time would differ.
     */
    const salonClock = DateTime.fromJSDate(appointment!.startTime)
      .setZone(business.timezone)
      .toFormat('h:mm a');
    const salonDate = DateTime.fromJSDate(appointment!.startTime)
      .setZone(business.timezone)
      .toFormat('cccc, LLLL d, yyyy');
    // The client's address is unique to this run, so it identifies the
    // confirmation on its own. That email carries the confirmation number,
    // which then ties each salon alert to this same booking.
    const confirmation = await waitForEmail({
      to: client.email,
      templateType: 'booking_confirmation',
    });
    const confirmationNumber = String(confirmation.metadata.appointmentId);
    await expect(
      page.getByText(confirmationNumber),
      'the email carries the number the client was shown'
    ).toBeVisible();
    expect(confirmation.subject).toContain(business.name);
    expect(confirmation.text).toContain(
      `Confirmation ID: ${confirmationNumber}`
    );
    expect(confirmation.text, 'the client is told salon time').toContain(
      `Time: ${salonClock}`
    );
    expect(confirmation.text).toContain(`Date: ${salonDate}`);

    const stylist = await prisma.staff.findUniqueOrThrow({
      where: { id: appointment!.staffId },
      select: { user: { select: { email: true } } },
    });
    for (const to of new Set([stylist.user.email, DEMO_OWNER_EMAIL])) {
      const alert = await waitForEmail({
        to,
        templateType: 'staff_booking_alert',
        where: email =>
          email.metadata.appointmentId === appointment!.id &&
          email.metadata.confirmationNumber === confirmationNumber,
      });
      expect(alert.subject).toContain(business.name);
      expect(alert.text).toContain(`${client.firstName} ${client.lastName}`);
      expect(alert.text, 'the salon is told salon time').toContain(
        `Time: ${salonClock}`
      );
    }

    /*
     * And it is on the owner's calendar — the last clause of the milestone's
     * definition of done, and the one nothing checked. The calendar rendered
     * a hardcoded empty list until 2026-10-02, so every booking this spec made
     * was invisible to the salon while the spec passed.
     */
    const ownerContext = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    try {
      const owner = await ownerContext.newPage();
      await signInAsOwner(owner);
      await owner.goto(`/dashboard/${business.slug}/appointments/calendar`);

      // The calendar is laid out in the salon's zone, not the browser's
      // (Sydney here, against a Los Angeles salon), so count the weeks to the
      // booking in the salon's calendar.
      const salonSunday = (instant: Date) => {
        const day = DateTime.fromJSDate(instant)
          .setZone(business.timezone)
          .startOf('day');
        return day.minus({ days: day.weekday % 7 });
      };
      const weeksAhead = Math.round(
        salonSunday(appointment!.startTime)
          .diff(salonSunday(new Date()), 'weeks')
          .as('weeks')
      );

      const today = owner.getByRole('button', { name: 'Today' });
      await expect(today).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
      for (let week = 0; week < weeksAhead; week += 1) {
        await owner.locator('button:right-of(:text("Today"))').first().click();
      }

      // At the salon's time. The calendar used to lay appointments out at
      // the viewer's hour, so from Sydney a 9 AM Los Angeles booking showed
      // at the wrong time of the wrong day (#59).
      const salonTime = DateTime.fromJSDate(appointment!.startTime)
        .setZone(business.timezone)
        .toFormat('h:mm a');
      await expect(
        owner
          .locator('div', { hasText: `${client.firstName} ${client.lastName}` })
          .filter({ hasText: salonTime })
          .first(),
        `the booking appears on the owner's calendar at ${salonTime}, salon time`
      ).toBeVisible({ timeout: 30_000 });
    } finally {
      await ownerContext.close();
    }

    /*
     * Remove what this run created.
     *
     * The spec books a real appointment against the seeded salon and used to
     * leave it there. Every run consumed one more slot on the same day, so a
     * developer's database degraded steadily: after about thirty runs the day
     * had no bookable slots left and the availability test above began failing
     * with "zero usually means business hours or staff availability are not
     * seeded" — pointing at the seed, which was fine, rather than at the
     * eighty-three appointments this spec had written. CI never saw it because
     * every run gets an empty database.
     *
     * Scoped to this run's own client rather than to a pattern, because the
     * other browser project may be mid-run in the next transaction.
     */
    const bookedDay = appointment!.startTime;

    await prisma.appointment.deleteMany({
      where: { businessId: business.id, client: { email: client.email } },
    });
    await prisma.client.deleteMany({
      where: { businessId: business.id, email: client.email },
    });

    /*
     * And the cached availability derived from it.
     *
     * Booking through the UI invalidates this correctly — book/route.ts calls
     * AvailabilityCacheInvalidation.handleAppointmentEvent. These deletes do
     * not go through the application, so nothing invalidates on their behalf,
     * and the cache keeps answering "no slots" for a day that is now empty
     * until its fifteen-minute TTL expires. Cleaning up the appointment but
     * not its cached shadow made the availability test fail on every run
     * rather than one in six, which is how this came to light.
     */
    await prisma.availabilityCache.deleteMany({
      where: {
        businessId: business.id,
        date: new Date(
          Date.UTC(
            bookedDay.getUTCFullYear(),
            bookedDay.getUTCMonth(),
            bookedDay.getUTCDate()
          )
        ),
      },
    });
  });
});
