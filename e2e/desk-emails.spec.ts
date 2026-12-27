import { type Page, devices } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { SHARED_DEVICE_COOKIE } from '../lib/device/shared-device';
import { expectNoViolations } from './support/axe';
import { bookNow, salonMinutes } from './support/book-now';
import { E2E_CRON_SECRET } from './support/cron';
import { emailsTo, waitForEmail } from './support/outbox';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * What a client hears from the desk: that the salon moved or cancelled their
 * visit, once its Undo has passed (#226); their receipt (#284); and a text
 * from the salon's own phone (#285).
 */

const prisma = new PrismaClient();
const made: string[] = [];
test.afterAll(async () => {
  await prisma.sale.deleteMany({ where: { appointmentId: { in: made } } });
  await prisma.appointment.deleteMany({ where: { id: { in: made } } });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

/** A visit with a phone and an email, and two free times on its day. */
async function visitAhead(page: Page, daysAhead: number) {
  const business = await seededBusiness();
  await signInAsOwner(page);
  const date = await nextOpenDate(business.id, daysAhead + projectIndex());
  const link = await prisma.staffService.findFirstOrThrow({
    where: {
      staff: { businessId: business.id, isActive: true, ...rosteredOn(date) },
      service: { isActive: true, duration: { lte: 60 } },
    },
    orderBy: [{ staffId: 'asc' }, { serviceId: 'asc' }],
    select: { staffId: true, serviceId: true },
  });
  const query = new URLSearchParams({
    serviceIds: link.serviceId,
    staffId: link.staffId,
    date,
  });
  const desk = `/api/businesses/${business.id}/desk`;
  const { slots } = (await (
    await page.request.get(`${desk}/availability?${query}`)
  ).json()) as { slots: { startTime: string }[] };
  expect(slots.length).toBeGreaterThan(8);
  const from = new Date(slots[0].startTime);
  const to = new Date(slots[Math.floor(slots.length / 2)].startTime);

  const stamp = `${Date.now()}`;
  const name = `Told ${stamp}`;
  const email = `told-${stamp}@example.test`;
  const booked = await page.request.post(desk, {
    data: {
      serviceIds: [link.serviceId],
      staffId: link.staffId,
      startTime: from.toISOString(),
      client: {
        firstName: 'Told',
        lastName: stamp,
        phone: `204${stamp.slice(-7)}`,
        email,
      },
    },
  });
  expect(booked.status(), await booked.text()).toBe(201);
  const { id } = (await booked.json()).appointment as { id: string };
  made.push(id);
  return { business, date, id, name, email, from, to };
}

const panel = (page: Page) => page.locator('[data-visit-panel]');
const block = (page: Page, name: string) =>
  page.locator('[data-visit]').filter({ hasText: name });

async function openVisit(page: Page, name: string) {
  await expect(async () => {
    if (!(await panel(page).isVisible())) await block(page, name).click();
    await expect(panel(page)).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
}

const toast = (page: Page, words: string) =>
  page.locator('[data-sonner-toast]').filter({ hasText: words });

test('emails a client once the desk is sure, and nothing when it is undone', async ({
  page,
  request,
}) => {
  const visit = await visitAhead(page, 24);
  const { id, name, email, from, to } = visit;
  const zone = visit.business.timezone;
  const clock = (at: Date) =>
    new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hour: 'numeric',
      minute: '2-digit',
    }).format(at);
  const option = (at: Date) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(at);
  const owed = () =>
    prisma.clientNotice.count({ where: { appointmentId: id } });
  /** The minute passes, and the server looks at what it owes. */
  const minutePasses = async () => {
    await prisma.clientNotice.updateMany({
      where: { appointmentId: id },
      data: { dueAt: new Date(Date.now() - 1000) },
    });
    const run = await request.post('/api/cron/reminders', {
      headers: { authorization: `Bearer ${E2E_CRON_SECRET}` },
    });
    expect(run.ok()).toBe(true);
    await expect.poll(owed).toBe(0);
  };
  const told = async (
    templateType: 'modification_notification' | 'cancellation_notification'
  ) => (await emailsTo({ to: email, templateType })).length;
  const move = async (at: Date) => {
    await openVisit(page, name);
    await panel(page).getByRole('button', { name: 'Move' }).click();
    const form = page.getByRole('form', { name: 'Move this visit' });
    await form.getByLabel('Time').selectOption(option(at));
    await form.getByRole('button', { name: 'Move visit' }).click();
  };
  const startsAt = async () =>
    (
      await prisma.appointment.findUniqueOrThrow({ where: { id } })
    ).startTime.toISOString();

  await page.goto(
    `/dashboard/${visit.business.slug}/appointments/calendar?date=${visit.date}`
  );
  await openVisit(page, name);
  await expect(
    panel(page).getByRole('checkbox', { name: /^Email Told if you move/ })
  ).toBeChecked();
  await expectNoViolations(page, '[data-visit-panel]');

  // Moved, then undone.
  await move(to);
  const moved = toast(page, 'moved to');
  await expect(moved).toContainText('Told will be emailed the new time.');
  await expect.poll(owed).toBe(1);
  await moved.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(startsAt).toBe(from.toISOString());
  await minutePasses();
  expect(await told('modification_notification')).toBe(0);

  // Moved, and meant.
  await expect(moved).toHaveCount(0);
  await move(to);
  await expect(moved).toBeVisible();
  await expect.poll(owed).toBe(1);
  await minutePasses();
  const email1 = await waitForEmail({
    to: email,
    templateType: 'modification_notification',
  });
  expect(email1.subject).toContain('has moved');
  expect(email1.text).toMatch(new RegExp(`Was: .+, ${clock(from)} `));
  expect(email1.text).toMatch(new RegExp(`Time: ${clock(to)} `));

  // Cancelled, called off from the message, and undone: they never knew.
  await openVisit(page, name);
  await panel(page).getByRole('button', { name: 'Cancel visit' }).click();
  const cancelled = toast(page, 'cancelled');
  await expect(cancelled).toContainText('emailed that it’s cancelled');
  await cancelled.getByRole('button', { name: 'Don’t email' }).click();
  await expect(cancelled).toContainText('No email will be sent.');
  await expect.poll(owed).toBe(0);
  await cancelled.getByRole('button', { name: 'Undo' }).click();
  await expect(block(page, name)).toBeVisible();
  await expect(cancelled).toHaveCount(0);

  // Told on the phone: the box says so before it happens.
  await openVisit(page, name);
  await panel(page)
    .getByRole('checkbox', { name: /^Email Told if you move/ })
    .click();
  await panel(page).getByRole('button', { name: 'Cancel visit' }).click();
  await expect(cancelled).toBeVisible();
  await expect(cancelled).not.toContainText('emailed');
  await cancelled.getByRole('button', { name: 'Undo' }).click();
  await expect(block(page, name)).toBeVisible();
  await expect(cancelled).toHaveCount(0);
  expect(await owed()).toBe(0);

  // Cancelled, and meant.
  await openVisit(page, name);
  await panel(page).getByRole('button', { name: 'Cancel visit' }).click();
  await expect(cancelled).toBeVisible();
  await expect.poll(owed).toBe(1);
  await minutePasses();
  await waitForEmail({ to: email, templateType: 'cancellation_notification' });
  expect(await told('cancellation_notification')).toBe(1);
  expect(await told('modification_notification')).toBe(1);
});

test('emails a receipt, where they booked with and where they ask', async ({
  page,
}) => {
  const business = await seededBusiness();
  test.skip(
    salonMinutes(business.timezone) >= 23 * 60,
    'Too late in the salon’s day to book a visit that ends today.'
  );
  await signInAsOwner(page);
  const stamp = `${Date.now()}`;
  const id = await bookNow(page, prisma, business.id, 'Paid', stamp);
  made.push(id);
  const email = `receipt-${stamp}@example.test`;
  await prisma.appointment.update({
    where: { id },
    data: { clientEmail: email },
  });
  const visit = `/api/businesses/${business.id}/desk/appointments/${id}`;
  await page.request.patch(visit, { data: { action: 'finish' } });
  const { lines, staffId } = await (
    await page.request.get(`${visit}/sale`)
  ).json();
  const sold = await page.request.post(`${visit}/sale`, {
    data: {
      lines: [{ serviceId: lines[0].serviceId, price: 4000 }],
      products: [],
      payments: [{ method: 'CARD', amount: 4000 }],
      tips: [{ staffId, method: 'CARD', amount: 500 }],
      total: 4000,
    },
  });
  expect(sold.status(), await sold.text()).toBe(201);

  await page.goto(`/dashboard/${business.slug}/appointments/calendar`);
  await openVisit(page, `Paid ${stamp}`);
  await panel(page).getByRole('button', { name: 'See the sale' }).click();
  const sheet = page.locator('[data-payment-sheet]');
  await expect(sheet.getByText(`Goes to ${email}`)).toBeVisible();
  await expectNoViolations(page, '[data-payment-sheet]');
  await sheet.getByRole('button', { name: 'Email receipt' }).click();
  await expect(sheet.getByText(`Receipt sent to ${email}`)).toBeVisible();
  const receipt = await waitForEmail({ to: email, templateType: 'receipt' });
  expect(receipt.subject).toBe(`Your receipt from ${business.name}`);
  expect(receipt.text).toContain(`${lines[0].name}: $40.00`);
  expect(receipt.text).toContain('Paid with card: $40.00');
  expect(receipt.text).toMatch(/Tip for .+, card: \$5\.00/);

  const other = `other-${stamp}@example.test`;
  await sheet.getByRole('button', { name: 'Another address' }).click();
  await sheet.getByLabel('Email for the receipt').fill(other);
  await sheet.getByRole('button', { name: 'Send receipt' }).click();
  await expect(sheet.getByText(`Receipt sent to ${other}`)).toBeVisible();
  await waitForEmail({ to: other, templateType: 'receipt' });
});

test.describe('on a phone', () => {
  const { hasTouch, isMobile } = devices['iPhone 12'];
  test.use({ hasTouch, isMobile, viewport: { width: 390, height: 844 } });

  test('texts a client with the message written, but not from a shared device', async ({
    page,
    baseURL,
  }) => {
    const { business, date, name } = await visitAhead(page, 26);
    const calendar = `/dashboard/${business.slug}/appointments/calendar?date=${date}`;
    await page.goto(calendar);
    await openVisit(page, name);
    const ask = panel(page).getByRole('link', {
      name: 'Ask if they’re coming',
    });
    await expect(ask).toBeVisible();
    const href = (await ask.getAttribute('href')) ?? '';
    expect(href).toMatch(/^sms:\+?\d+\?&body=/);
    expect(decodeURIComponent(href)).toContain(
      `Hi Told, it’s ${business.name}. You’re booked with`
    );
    // The visit is days away: nobody is running late for it.
    await expect(panel(page).getByText('running late')).toHaveCount(0);

    await page
      .context()
      .addCookies([{ name: SHARED_DEVICE_COOKIE, value: '1', url: baseURL! }]);
    await page.goto(calendar);
    // A shared device says "Told 1.", so by the only visit that starts so.
    await openVisit(page, 'Told');
    await expect(panel(page).getByRole('link', { name: /^Ask/ })).toHaveCount(
      0
    );
  });
});
