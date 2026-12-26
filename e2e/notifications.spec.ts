import { type Page } from '@playwright/test';
import { expect, newContext, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import {
  DEMO_EMMA_EMAIL,
  DEMO_MIKE_EMAIL,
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
 * A stylist's real notifications (#104): a booking made with them shows on
 * the header's bell, opens its day on the calendar, and is marked read. Each
 * project uses its own stylist login, so one marking all read can't clear
 * what the other is checking.
 */

const prisma = new PrismaClient();
test.afterAll(async () => {
  await prisma.appointment.deleteMany({
    where: { clientName: { startsWith: 'Notice ' } },
  });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

async function signInAs(page: Page, email: string) {
  await page.goto('/auth/signin');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });
}

test('a booking with a stylist rings their bell, and opens its day', async ({
  page,
  browser,
}) => {
  const business = await seededBusiness();
  const email = [DEMO_EMMA_EMAIL, DEMO_MIKE_EMAIL][projectIndex() % 2];
  const stylist = await prisma.staff.findFirstOrThrow({
    where: { businessId: business.id, user: { email } },
    select: { id: true },
  });

  // A day this stylist works, clear of the other specs' days.
  let date = '';
  for (let skip = 20; skip < 40 && !date; skip += 1) {
    const candidate = await nextOpenDate(business.id, skip);
    const rostered = await prisma.staff.count({
      where: { id: stylist.id, ...rosteredOn(candidate) },
    });
    if (rostered) date = candidate;
  }
  expect(date, 'a day the stylist works').not.toBe('');
  const { serviceId } = await prisma.staffService.findFirstOrThrow({
    where: { staffId: stylist.id, service: { isActive: true } },
    select: { serviceId: true },
  });

  // The owner books it at the desk; the stylist hears about it.
  await signInAsOwner(page);
  const slots: { startTime: string }[] = (
    await (
      await page.request.get(
        `/api/businesses/${business.id}/desk/availability?${new URLSearchParams(
          { serviceIds: serviceId, staffId: stylist.id, date }
        )}`
      )
    ).json()
  ).slots;
  expect(slots.length).toBeGreaterThan(0);
  const lastName = `Notice${Date.now()}`;
  const booked = await page.request.post(
    `/api/businesses/${business.id}/desk`,
    {
      data: {
        serviceIds: [serviceId],
        staffId: stylist.id,
        startTime: slots[0].startTime,
        client: {
          firstName: 'Bell',
          lastName,
          phone: `204${String(Date.now()).slice(-7)}`,
        },
      },
    }
  );
  expect(booked.status(), await booked.text()).toBe(201);
  // Named by the desk's new client: the cleanup above finds it by this.
  await prisma.appointment.updateMany({
    where: { id: (await booked.json()).appointment.id },
    data: { clientName: `Notice ${lastName}` },
  });

  const context = await newContext(browser);
  const mine = await context.newPage();
  await signInAs(mine, email);
  const bell = mine.getByRole('button', {
    name: /^Notifications, \d+ unread$/,
  });
  await expect(bell).toBeVisible({ timeout: 60_000 });

  // Before hydration the click does nothing: again until the list opens.
  const list = mine.locator('[data-notifications]');
  await expect(async () => {
    if (!(await list.isVisible())) await bell.click();
    await expect(list).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  const notice = list.locator('li').filter({ hasText: `Bell ${lastName}` });
  await expect(notice).toHaveAttribute('data-notice', 'unread');

  await notice.getByRole('link').click();
  await mine.waitForURL(new RegExp(`/appointments/calendar\\?date=${date}`));
  await expect(
    mine.locator('[data-visit]').filter({ hasText: `Bell ${lastName}` })
  ).toBeVisible({ timeout: 60_000 });

  // Read now, and Mark all read empties the bell.
  const after = mine.getByRole('button', { name: /^Notifications/ });
  await after.click();
  await expect(notice).toHaveAttribute('data-notice', 'read');
  const markAll = list.getByRole('button', { name: 'Mark all read' });
  if (await markAll.isVisible()) await markAll.click();
  await expect(after).toHaveAccessibleName('Notifications');
  expect(
    await prisma.staffNotification.count({
      where: { staffId: stylist.id, isRead: false },
    })
  ).toBe(0);
  await context.close();
});

test('the owner, who is no stylist here, has no bell', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  await page.goto(`/dashboard/${business.slug}`);
  await expect(page.locator('[data-figures]')).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    page.getByRole('button', { name: /^Notifications/ })
  ).toHaveCount(0);
});
