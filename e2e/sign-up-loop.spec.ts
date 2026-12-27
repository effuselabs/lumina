import { expect, newContext, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { DateTime } from 'luxon';
import { STEP_TRANSITION_TIMEOUT, bookFirstSlot } from './support/booking-page';
import { waitForEmail } from './support/outbox';

/**
 * THE WHOLE LOOP, from nothing (#165).
 *
 * CLAUDE.md's definition of done for the first release: an owner signs up,
 * creates services, staff and hours, a client books at /book/[businessId],
 * both are emailed, and the appointment is on the calendar.
 * `booking-loop.spec.ts` proves the middle against seeded data. This proves
 * the rest: nothing here is seeded, so every row the booking depends on was
 * made through the product.
 *
 * Writing it found that a salon which signed up could not be booked at all:
 * its opening hours never reached availability (#193), and nobody in it was
 * bookable (#194). Onboarding now asks whether the owner takes appointments;
 * this owner does, which is the "staff" in the definition of done.
 *
 * Emails are read from the test outbox, never a real inbox. Real delivery is
 * checked on staging once the sending domain is verified (#120).
 */

const prisma = new PrismaClient();

test.afterAll(async () => {
  await prisma.$disconnect();
});

test('an owner signs up, sets up, and is booked by a client', async ({
  page,
  browser,
}) => {
  // Sign-up, four onboarding steps, a service, a booking through four steps
  // and the calendar, each a cold compile on the first project to get there.
  test.setTimeout(240_000);

  // Unique per run and per browser project, which run at the same time.
  // Letters only in the names: the booking form rejects digits there.
  const stamp = `${Date.now()}${test.info().parallelIndex}`;
  const owner = {
    name: 'Avery Quinn',
    email: `owner-${stamp}@example.test`,
    password: `loop-${stamp}-password`,
  };
  const salonName = `Sign Up Loop ${stamp}`;
  const serviceName = `Signature Cut ${stamp}`;
  const cancellationPolicy = 'Call us the day before if plans change.';
  const client = {
    firstName: 'Signup',
    lastName: 'Loop',
    email: `signup-loop-client-${stamp}@example.test`,
    phone: `555${stamp.slice(-7)}`,
  };

  try {
    // 1 — The owner signs up.
    await page.goto('/auth/signup');
    await page.locator('#name').fill(owner.name);
    await page.locator('#email').fill(owner.email);
    await page.locator('#businessName').fill(salonName);
    await page.locator('#password').fill(owner.password);
    await page.getByRole('button', { name: /create account/i }).click();
    await page.waitForURL(/\/onboarding/, { timeout: 30_000 });

    // 2 — Onboarding: the salon, where it is, its hours, how clients book.
    // The name typed at sign-up comes along. Business email and phone are
    // left blank: they are optional, and a blank email used to fail
    // onboarding at the last step with "Invalid email format".
    const next = page.getByRole('button', { name: /^continue$/i });
    await expect(page.getByLabel('Salon name')).toHaveValue(salonName, {
      timeout: STEP_TRANSITION_TIMEOUT,
    });
    await next.click();

    // The browser's zone picks the country; this salon is in New York.
    await page.getByLabel('Country').selectOption('US');
    await page.getByLabel('Time zone').selectOption('America/New_York');
    await page.getByLabel('Street address').fill('100 Loop Street');
    await page.getByLabel('City').fill('Springfield');
    await page.getByLabel('State').fill('NY');
    await page.getByLabel('ZIP code').fill('10001');
    await next.click();

    // The default week, Monday to Saturday, with the owner taking bookings.
    await expect(
      page.getByRole('heading', { name: `When is ${salonName} open?` })
    ).toBeVisible();
    await expect(
      page.getByRole('switch', { name: /i take appointments myself/i })
    ).toBeChecked();
    await next.click();

    await expect(
      page.getByRole('switch', { name: /clients can book online/i })
    ).toBeChecked();
    await page.getByLabel('Cancellation policy').fill(cancellationPolicy);
    await page.getByRole('button', { name: /^create the salon$/i }).click();

    // Onboarding ends on the booking link, and on the menu still to fill.
    await page.waitForURL(/\/dashboard\/[^/]+\/welcome$/, { timeout: 60_000 });
    await expect(
      page.getByRole('heading', { level: 1, name: `${salonName} is set up` })
    ).toBeVisible();

    const business = await prisma.business.findFirstOrThrow({
      where: { name: salonName },
      select: { id: true, slug: true, timezone: true, currency: true },
    });
    expect(business.timezone).toBe('America/New_York');
    expect(business.currency).toBe('USD');
    await expect(page.locator('[data-booking-link]')).toContainText(
      `/book/${business.id}`
    );

    // 3 — A service, from the welcome page's way to the menu.
    await page.getByRole('link', { name: /^add services$/i }).click();
    await page.waitForURL(`**/dashboard/${business.slug}/services`);
    // The menu's sheet; before hydration a click does nothing, so again
    // until it opens. The owner takes appointments, so it starts as theirs.
    const sheet = page.locator('[data-service-sheet]');
    await expect(async () => {
      if (!(await sheet.isVisible())) {
        await page.getByRole('button', { name: /add a service/i }).click();
      }
      await expect(sheet).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: STEP_TRANSITION_TIMEOUT });
    await sheet.getByLabel('Name').fill(serviceName);
    await sheet.getByLabel(/^price/i).fill('45');
    await sheet.getByLabel(/^length/i).fill('45');
    await sheet.getByRole('button', { name: /^add service$/i }).click();
    await expect(sheet).toBeHidden({ timeout: 15_000 });
    await expect(page.getByText(serviceName).first()).toBeVisible();

    // 4 — A client books, a week or more out on an open day. Each browser
    // project takes a different day so they never compete for one slot —
    // though with a salon each, they could not anyway.
    const openDays = new Set(
      (
        await prisma.businessHours.findMany({
          where: { businessId: business.id, isClosed: false },
          select: { dayOfWeek: true },
        })
      ).map(day => day.dayOfWeek)
    );
    expect(openDays.size, 'onboarding saved open days').toBeGreaterThan(0);
    const day = new Date();
    day.setUTCDate(day.getUTCDate() + 7);
    while (!openDays.has(day.getUTCDay())) day.setUTCDate(day.getUTCDate() + 1);
    const isoDate = day.toISOString().slice(0, 10);

    const clientContext = await newContext(browser, {
      baseURL: test.info().project.use.baseURL,
    });
    try {
      await bookFirstSlot(await clientContext.newPage(), {
        businessId: business.id,
        serviceName,
        isoDate,
        client,
      });
    } finally {
      await clientContext.close();
    }

    const appointment = await prisma.appointment.findFirstOrThrow({
      where: { businessId: business.id, client: { email: client.email } },
      include: { staff: { select: { userId: true } } },
    });
    const ownerUser = await prisma.user.findUniqueOrThrow({
      where: { email: owner.email },
      select: { id: true },
    });
    expect(appointment.staff.userId, 'booked with the owner').toBe(
      ownerUser.id
    );

    // 5 — Both parties are emailed, in the salon's time.
    const salonClock = DateTime.fromJSDate(appointment.startTime)
      .setZone(business.timezone)
      .toFormat('h:mm a');
    const confirmation = await waitForEmail({
      to: client.email,
      templateType: 'booking_confirmation',
    });
    expect(confirmation.subject).toContain(salonName);
    expect(confirmation.text).toContain(serviceName);
    expect(confirmation.text).toContain(`Time: ${salonClock}`);
    // What it asks of the client is what the owner wrote, and no more (#249).
    for (const body of [confirmation.text, confirmation.html]) {
      expect(body).toContain(cancellationPolicy);
      expect(body).not.toMatch(/medical|valid ID|minutes early/i);
    }

    const alert = await waitForEmail({
      to: owner.email,
      templateType: 'staff_booking_alert',
      where: email => email.metadata.appointmentId === appointment.id,
    });
    expect(alert.subject).toContain(salonName);
    expect(alert.text).toContain(`${client.firstName} ${client.lastName}`);
    expect(alert.text).toContain(`Time: ${salonClock}`);

    // 6 — And it is on the owner's calendar, at salon time. The owner is
    // still signed in from step 1.
    const salonStart = DateTime.fromJSDate(appointment.startTime).setZone(
      business.timezone
    );
    await page.goto(
      `/dashboard/${business.slug}/appointments/calendar?date=${salonStart.toISODate()}`
    );
    const salonLabel = salonStart.toFormat(
      salonStart.minute === 0 ? 'h a' : 'h:mm a'
    );
    await expect(
      page
        .locator('[data-visit]')
        .filter({ hasText: `${client.firstName} ${client.lastName}` })
        .first(),
      `the booking is on the owner's calendar at ${salonClock}`
    ).toContainText(`, ${salonLabel}–`, {
      timeout: STEP_TRANSITION_TIMEOUT,
    });
  } finally {
    // Everything this run made hangs off the salon and the owner, and both
    // cascade. Clients are per salon, so they go with it.
    await prisma.business.deleteMany({ where: { name: salonName } });
    await prisma.user.deleteMany({ where: { email: owner.email } });
  }
});
