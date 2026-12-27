import { type Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { DateTime } from 'luxon';
import { DEMO_OWNER_EMAIL } from '../prisma/demo-accounts';
import { expectNoViolations } from './support/axe';
import { bookFirstSlot, firstTime } from './support/booking-page';
import { waitForEmail } from './support/outbox';
import {
  bookableServiceOn,
  nextOpenDate,
  projectIndex,
  seededBusiness,
} from './support/seeded-business';
import { expect, test } from './support/test';

/**
 * A client changes their own visit (#84): booked online, moved and then
 * cancelled from the link in their email, with no account. The salon hears of
 * both, and a link nobody made opens nothing.
 */

const prisma = new PrismaClient();
const stamp = Date.now();
const client = {
  firstName: 'Visit',
  lastName: 'Changer',
  email: '',
  phone: '',
};

test.beforeAll(() => {
  client.email = `visit-changer-${stamp}-${projectIndex()}@example.test`;
  client.phone = `556${String(stamp).slice(-6)}${projectIndex()}`;
});
test.afterAll(async () => {
  await prisma.appointment.deleteMany({
    where: { clientEmail: client.email },
  });
  await prisma.client.deleteMany({ where: { email: client.email } });
  await prisma.$disconnect();
});

const linkIn = (text: string) =>
  text.match(/https?:\/\/[^\s]+(\/booking\/[^\s]+)/)?.[1] ?? '';

/** A phone page never scrolls sideways. */
async function expectNoSidewaysScroll(page: Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(0);
}

test('moves and then cancels a visit from the email', async ({ page }) => {
  test.setTimeout(120_000);
  const business = await seededBusiness();
  const isoDate = await nextOpenDate(business.id, 24 + projectIndex());
  const service = await bookableServiceOn(
    business.id,
    new Date(`${isoDate}T00:00:00Z`).getUTCDay()
  );
  await bookFirstSlot(page, {
    businessId: business.id,
    serviceName: service.name,
    isoDate,
    client,
  });
  const visit = await prisma.appointment.findFirstOrThrow({
    where: { businessId: business.id, clientEmail: client.email },
    include: { staff: { include: { user: { select: { email: true } } } } },
  });
  const salonTime = (instant: Date) =>
    DateTime.fromJSDate(instant).setZone(business.timezone).toFormat('h:mm a');

  // The ticket links to the same page as the email.
  const confirmation = await waitForEmail({
    to: client.email,
    templateType: 'booking_confirmation',
  });
  const path = linkIn(confirmation.text);
  expect(path).toContain(visit.id);
  await expect(
    page.getByRole('link', { name: 'Change or cancel' })
  ).toHaveAttribute('href', path);

  // With no cookies of the booking page's: a mail app opens its own browser.
  await page.context().clearCookies();
  await page.goto(path);
  await expect(page).toHaveTitle(/Your appointment/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    /noindex/
  );
  await expect(
    page.getByRole('heading', { name: 'You’re booked' })
  ).toBeVisible();
  await expectNoViolations(page, 'main');
  await expectNoSidewaysScroll(page);

  // Move it. A tap before hydration is lost, so it is retried.
  const times = page.getByRole('heading', { name: 'Choose a time' });
  await expect(async () => {
    await page.getByRole('button', { name: 'Change the time' }).click();
    await expect(times).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await expect(times).toBeFocused();
  const time = firstTime(page);
  await expect(time).toBeVisible({ timeout: 15_000 });
  await expectNoViolations(page, 'main');
  await expectNoSidewaysScroll(page);
  const chosen = (await time.textContent())!.trim();
  await time.click();
  await expect(
    page.getByRole('heading', { name: 'Move your appointment?' })
  ).toBeFocused();
  await expectNoViolations(page, 'main');
  await page.getByRole('button', { name: 'Move it' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Your appointment is moved. An email with the details is on its way.'
  );

  const moved = await prisma.appointment.findUniqueOrThrow({
    where: { id: visit.id },
  });
  expect(moved.startTime).not.toEqual(visit.startTime);
  expect(salonTime(moved.startTime)).toBe(chosen);
  expect(moved.staffId).toBe(visit.staffId);
  expect(Number(moved.totalPrice)).toBe(Number(visit.totalPrice));
  // The ticket shows the new time without a reload.
  await expect(page.locator('[data-ticket]')).toContainText(
    chosen.split(' ')[0]
  );

  const movedEmail = await waitForEmail({
    to: client.email,
    templateType: 'modification_notification',
  });
  expect(movedEmail.text).toContain(`Time: ${chosen}`);
  expect(linkIn(movedEmail.text)).toBe(path);
  for (const to of new Set([visit.staff.user!.email, DEMO_OWNER_EMAIL])) {
    const alert = await waitForEmail({
      to,
      templateType: 'staff_move_alert',
      where: email => email.metadata.appointmentId === visit.id,
    });
    expect(alert.text).toContain('Visit Changer');
  }

  // Cancel it.
  await page.getByRole('button', { name: 'Cancel appointment' }).click();
  await expect(
    page.getByRole('heading', { name: 'Cancel your appointment?' })
  ).toBeFocused();
  await expectNoViolations(page, 'main');
  await page.getByRole('button', { name: 'Cancel appointment' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Your appointment is cancelled.'
  );
  await expect(
    page.getByRole('heading', { name: 'Cancelled', exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Book another appointment' })
  ).toHaveAttribute('href', `/book/${business.id}`);
  await expectNoViolations(page, 'main');

  expect(
    (await prisma.appointment.findUniqueOrThrow({ where: { id: visit.id } }))
      .status
  ).toBe('CANCELLED');
  await waitForEmail({
    to: client.email,
    templateType: 'cancellation_notification',
  });
  await waitForEmail({
    to: visit.staff.user!.email,
    templateType: 'staff_cancellation_alert',
    where: email => email.metadata.appointmentId === visit.id,
  });
  const told = await prisma.staffNotification.findMany({
    where: { businessId: business.id, staffId: visit.staffId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const about = told.filter(
    ({ metadata }) =>
      (metadata as { appointmentId?: string } | null)?.appointmentId ===
      visit.id
  );
  expect(about.map(({ type }) => type)).toEqual(
    expect.arrayContaining(['BOOKING_MODIFIED', 'BOOKING_CANCELLED'])
  );

  // Pressed again from another tab, it says so and changes nothing.
  const again = await page.request.patch(
    `/api/public/visit/${path.split('/')[2]}`,
    {
      data: { action: 'cancel' },
    }
  );
  expect(again.status()).toBe(400);
});

test('a link nobody made opens nothing', async ({ page }) => {
  const business = await seededBusiness();
  const { id } = await prisma.appointment.findFirstOrThrow({
    where: { businessId: business.id },
    select: { id: true },
  });
  for (const link of [id, `${id}.${'0'.repeat(40)}`]) {
    const response = await page.goto(`/booking/${link}`);
    expect(response?.status()).toBe(404);
    await expect(
      page.getByRole('heading', {
        name: 'This link doesn’t open an appointment',
      })
    ).toBeVisible();
    for (const answer of [
      await page.request.get(`/api/public/visit/${link}/times?date=2026-12-30`),
      await page.request.patch(`/api/public/visit/${link}`, {
        data: { action: 'cancel' },
      }),
    ]) {
      expect(answer.status()).toBe(404);
    }
  }
});
