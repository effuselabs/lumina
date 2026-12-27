import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { DEMO_EMMA_EMAIL, DEMO_PASSWORD } from '../prisma/demo-accounts';
import { signInAsOwner } from './support/sign-in';
import { expectNoViolations } from './support/axe';
import { seededBusiness } from './support/seeded-business';

/**
 * Stage 5d's definition of done (#161): the overview is Today for the
 * owner, with the day's figures and a check-in from Now and next, and My
 * day for a stylist, who doesn't see the salon's takings unless the owner
 * shares them — not hidden on the screen, never sent. Each figure's
 * arithmetic is pinned in __tests__/lib/calendar/today.test.ts.
 */

const prisma = new PrismaClient();
/** Only this worker's bookings: another may still be looking at its own. */
const made: string[] = [];
test.afterAll(async () => {
  await prisma.appointment.deleteMany({
    where: { id: { in: made } },
  });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

/** Minutes past midnight at the salon, now. */
function salonMinutes(timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const part = (type: string) =>
    Number(parts.find(each => each.type === type)?.value ?? 0);
  return part('hour') * 60 + part('minute');
}

async function openToday(page: Page, slug: string) {
  await page.goto(`/dashboard/${slug}`);
  await expect(page.locator('[data-figures]')).toBeVisible({
    timeout: 60_000,
  });
}

async function signInAs(page: Page, email: string) {
  await page.goto('/auth/signin');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });
}

test('the owner sees Today, and checks a client in from Now and next', async ({
  page,
}) => {
  const business = await seededBusiness();
  // A visit starting this quarter hour has to end before midnight.
  test.skip(
    salonMinutes(business.timezone) >= 23 * 60,
    'Too late in the salon’s day to book a visit that ends today.'
  );
  await signInAsOwner(page);

  // Booked at the desk, outside hours if need be (the owner may), for the
  // first short service whose stylist is free this quarter hour.
  const quarter = new Date(Math.floor(Date.now() / 900_000) * 900_000);
  const candidates = await prisma.staffService.findMany({
    where: {
      staff: { businessId: business.id, isActive: true },
      service: { isActive: true, duration: { lte: 45 } },
    },
    select: { staffId: true, serviceId: true },
    take: 20,
  });
  const name = `Arrive ${Date.now()}`;
  let id: string | undefined;
  for (const { staffId, serviceId } of candidates) {
    const response = await page.request.post(
      `/api/businesses/${business.id}/desk`,
      {
        data: {
          serviceIds: [serviceId],
          staffId,
          startTime: quarter.toISOString(),
          anyTime: true,
          client: {
            firstName: 'Today',
            lastName: name,
            phone: `204${String(Date.now()).slice(-7)}`,
          },
        },
      }
    );
    if (response.status() === 201) {
      id = (await response.json()).appointment.id;
      break;
    }
  }
  expect(id, 'a stylist free this quarter hour').toBeDefined();
  made.push(id!);

  await openToday(page, business.slug);
  await expect(page.getByText(`Today at ${business.name}`)).toBeVisible();
  const strip = page.locator('[data-figures]');
  for (const label of [
    'Visits',
    'Arrived',
    'Still to come',
    'Free time',
    'Takings',
  ]) {
    await expect(strip.locator(`[data-figure="${label}"]`)).toBeVisible();
  }
  // The six quick-action tiles and the stat cards are gone.
  await expect(page.locator('.quick-actions-container')).toHaveCount(0);
  await expect(page.locator('.stat-card')).toHaveCount(0);

  const row = page.locator('[data-next-visit]').filter({ hasText: name });
  await expect(row).toBeVisible();
  const arrivedBefore = Number(
    await strip.locator('[data-figure="Arrived"] dd').first().textContent()
  );
  // The row says Arrived the moment it is tapped, before the save lands, so
  // the test waits for the save itself rather than polling the database for
  // a few seconds: under a busy CI runner the save took longer than that.
  const saved = (undo: boolean) =>
    page.waitForResponse(
      response =>
        response.request().method() === 'PATCH' &&
        response.url().endsWith(`/desk/appointments/${id}`) &&
        response.request().postDataJSON()?.action ===
          (undo ? 'undo-check-in' : 'check-in')
    );
  const checkedIn = saved(false);
  // Before hydration the click does nothing: again until it takes.
  await expect(async () => {
    if (await row.getByRole('button', { name: /^Check in/ }).isVisible()) {
      await row.getByRole('button', { name: /^Check in/ }).click();
    }
    await expect(row).toContainText('Arrived', { timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await expect(strip.locator('[data-figure="Arrived"] dd').first()).toHaveText(
    String(arrivedBefore + 1)
  );
  expect((await checkedIn).ok(), 'the check-in saved').toBe(true);
  await expect
    .poll(
      async () =>
        (
          await prisma.appointment.findUniqueOrThrow({
            where: { id },
            select: { checkedInAt: true },
          })
        ).checkedInAt
    )
    .not.toBeNull();

  // Still arrived after a reload, and Undo takes it back.
  await page.reload();
  await expect(row).toContainText('Arrived');
  const undone = saved(true);
  await row.getByRole('button', { name: /^Undo/ }).click();
  await expect(row.getByRole('button', { name: /^Check in/ })).toBeVisible();
  expect((await undone).ok(), 'the undo saved').toBe(true);
  await expect
    .poll(
      async () =>
        (
          await prisma.appointment.findUniqueOrThrow({
            where: { id },
            select: { checkedInAt: true },
          })
        ).checkedInAt
    )
    .toBeNull();

  // Done (#266), then Undo, then a no-show: the row stays with its Undo, the
  // figures follow, and the client's history says so.
  const status = async () =>
    (
      await prisma.appointment.findUniqueOrThrow({
        where: { id },
        select: { status: true },
      })
    ).status;
  await row.getByRole('button', { name: /^Check in/ }).click();
  await row.getByRole('button', { name: /^Done with/ }).click();
  await expect(row.getByText('Done', { exact: false })).toBeVisible();
  await expect.poll(status).toBe('COMPLETED');
  await expectNoViolations(page, '[data-today]');
  await row.getByRole('button', { name: /^Undo/ }).click();
  await expect.poll(status).toBe('SCHEDULED');
  await row.getByRole('button', { name: /^Undo.*check-in/ }).click();
  await row.getByRole('button', { name: /^No-show/ }).click();
  await expect.poll(status).toBe('NO_SHOW');
  await expect(row).toContainText('No-show');

  const { clientId } = await prisma.appointment.findUniqueOrThrow({
    where: { id },
    select: { clientId: true },
  });
  await page.goto(`/dashboard/${business.slug}/clients?client=${clientId}`);
  await expect(page.locator('[data-client-sheet]')).toContainText(
    'Didn’t come',
    { timeout: 60_000 }
  );
});

test('a stylist sees My day, and not the salon’s takings', async ({ page }) => {
  const business = await seededBusiness();
  const { showTakingsToStaff } = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
    select: { showTakingsToStaff: true },
  });
  expect(showTakingsToStaff, 'off, as every salon starts').toBe(false);

  await signInAs(page, DEMO_EMMA_EMAIL);
  await openToday(page, business.slug);
  await expect(page.getByText('My day', { exact: true })).toBeVisible();
  const strip = page.locator('[data-figures]');
  await expect(strip.locator('[data-figure="Your visits"]')).toBeVisible();
  await expect(strip.locator('[data-figure="Takings"]')).toHaveCount(0);

  // Not sent either: the page as the server sends it carries no figure.
  const html = await (
    await page.request.get(`/dashboard/${business.slug}`)
  ).text();
  expect(html).not.toMatch(/takings\\?"\s*:\s*-?\d/);
  expect(html).toMatch(/takings\\?"\s*:\s*null/);
});

test('passes axe in both themes', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate(
      picked => window.localStorage.setItem('lumina-theme', picked),
      theme
    );
    await openToday(page, business.slug);
    const { violations } = await new AxeBuilder({ page })
      .include('[data-today]')
      .analyze();
    expect(
      violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`),
      theme
    ).toEqual([]);
  }
});
