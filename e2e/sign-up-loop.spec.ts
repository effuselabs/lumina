import { expect, test } from '@playwright/test';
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
  // Sign-up, five onboarding steps, a service, a booking through four steps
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

    // 2 — Onboarding: the salon, its address, pay model, settings, hours.
    const next = page.getByRole('button', { name: /^continue$/i });
    await page
      .getByRole('textbox', { name: /business name/i })
      .fill(salonName, { timeout: STEP_TRANSITION_TIMEOUT });
    await next.click();

    await page
      .getByRole('textbox', { name: /street address/i })
      .fill('100 Loop Street');
    await page.getByRole('textbox', { name: /city/i }).fill('Springfield');
    await page.getByRole('textbox', { name: /state/i }).fill('NY');
    await page.getByRole('textbox', { name: /zip|postal/i }).fill('10001');
    await next.click();

    await expect(
      page.getByText(/how do you pay your staff/i).first()
    ).toBeVisible();
    await next.click();
    await expect(
      page.getByText(/enable booking system/i).first()
    ).toBeVisible();
    await next.click();

    // Business email and phone are left blank: they are optional, and a blank
    // email used to fail onboarding at the last step with "Invalid email
    // format".
    // The default week, Monday to Saturday, with the owner taking bookings.
    const takesAppointments = page.getByRole('switch', {
      name: /i take appointments myself/i,
    });
    await expect(takesAppointments).toBeChecked();
    await page.getByRole('button', { name: /complete setup/i }).click();
    await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 60_000 });

    const business = await prisma.business.findFirstOrThrow({
      where: { name: salonName },
      select: { id: true, slug: true, timezone: true },
    });

    // 3 — A service, through the dashboard.
    await page.goto(`/dashboard/${business.slug}/services`);
    await page
      .getByRole('button', { name: /add service/i })
      .first()
      .click({ timeout: STEP_TRANSITION_TIMEOUT });
    const dialog = page.getByRole('dialog');
    await dialog
      .getByRole('textbox', { name: /service name/i })
      .fill(serviceName);
    await dialog.getByRole('spinbutton', { name: /price/i }).fill('45');
    await dialog.getByRole('spinbutton', { name: /duration/i }).fill('45');
    await dialog.getByRole('button', { name: /create service/i }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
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

    const clientContext = await browser.newContext({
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
    await page.goto(`/dashboard/${business.slug}/appointments/calendar`);
    const salonSunday = (instant: Date) => {
      const start = DateTime.fromJSDate(instant)
        .setZone(business.timezone)
        .startOf('day');
      return start.minus({ days: start.weekday % 7 });
    };
    const weeksAhead = Math.round(
      salonSunday(appointment.startTime)
        .diff(salonSunday(new Date()), 'weeks')
        .as('weeks')
    );
    await expect(page.getByRole('button', { name: 'Today' })).toBeVisible({
      timeout: STEP_TRANSITION_TIMEOUT,
    });
    for (let week = 0; week < weeksAhead; week += 1) {
      await page.locator('button:right-of(:text("Today"))').first().click();
    }
    await expect(
      page
        .locator('div', { hasText: `${client.firstName} ${client.lastName}` })
        .filter({ hasText: salonClock })
        .first(),
      `the booking is on the owner's calendar at ${salonClock}`
    ).toBeVisible({ timeout: 30_000 });
  } finally {
    // Everything this run made hangs off the salon and the owner, and both
    // cascade. Clients are per salon, so they go with it.
    await prisma.business.deleteMany({ where: { name: salonName } });
    await prisma.user.deleteMany({ where: { email: owner.email } });
  }
});
