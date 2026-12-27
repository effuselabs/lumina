import { PrismaClient } from '@prisma/client';
import { DEMO_EMMA_EMAIL, DEMO_PASSWORD } from '../prisma/demo-accounts';
import { expectNoViolations } from './support/axe';
import { projectIndex, seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * The day's sales, and closing the till (#269), on a past day of the seeded
 * salon: closing today would stop the payment tests from voiding a sale.
 * The sums are pinned in __tests__/lib/sales/day.test.ts.
 */

const prisma = new PrismaClient();
const days: string[] = [];
test.afterAll(async () => {
  await prisma.tillClose.deleteMany({
    where: { date: { in: days.map(day => new Date(`${day}T00:00:00Z`)) } },
  });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

test('an owner counts a past day, notes the difference, and counts again', async ({
  page,
}) => {
  const business = await seededBusiness();
  // A day with cash in it, each browser its own.
  const cash = await prisma.transaction.findMany({
    where: {
      businessId: business.id,
      type: 'PAYMENT',
      paymentMethod: 'CASH',
      createdAt: { lt: new Date(Date.now() - 3 * 86_400_000) },
    },
    select: { createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  const dates = [
    ...new Set(
      cash.map(each =>
        new Intl.DateTimeFormat('en-CA', {
          timeZone: business.timezone,
        }).format(each.createdAt)
      )
    ),
  ];
  const date = dates[projectIndex()];
  days.push(date);

  await signInAsOwner(page);
  await page.goto(`/dashboard/${business.slug}/sales?date=${date}`);
  const sheet = page.locator(`[data-sales-day="${date}"]`);
  const till = page.locator('[data-till]');
  await expect(sheet.locator('[data-by-method]')).toContainText('Cash');
  await expect(till.locator('[data-expected]')).toBeVisible();

  const dollars = async (selector: string) =>
    Number(
      (await till.locator(selector).textContent())?.replace(/[^\d.]/g, '')
    );
  // Typed until it takes: before hydration it does nothing, and typing the
  // same again afterwards is no change to React, so it is emptied first.
  await expect(async () => {
    await till.getByLabel('Float it started with').fill('');
    await till.getByLabel('Float it started with').fill('200');
    expect(await dollars('[data-expected]')).toBeGreaterThan(200);
  }).toPass({ timeout: 30_000 });
  await till.getByLabel(/^Taken out/).fill('10');
  const expected = await dollars('[data-expected]');

  await till.getByRole('button', { name: 'Close the day' }).click();
  await expect(till.getByRole('alert')).toHaveText(
    'Count the cash in the till and enter it.'
  );
  await till.getByLabel('Counted').fill((expected - 3).toFixed(2));
  await expect(till.locator('[data-difference]')).toHaveText('$3.00 short');
  await till.getByLabel(/^Note/).fill('Gave change for a twenty');
  await expectNoViolations(page, '[data-sales-day]');
  await till.getByRole('button', { name: 'Close the day' }).click();

  const closes = till.locator('[data-closes] li');
  await expect(closes.first()).toContainText('$3.00 short');
  await expect(closes.first()).toContainText('Gave change for a twenty');
  await expect(sheet).toContainText('Closed');

  // Found the $3: counted again, and the first count stays on record.
  await till.getByRole('button', { name: 'Count it again' }).click();
  await expect(till.getByLabel('Float it started with')).toHaveValue('200.00');
  await till.getByLabel('Counted').fill(expected.toFixed(2));
  await till.getByRole('button', { name: 'Close the day' }).click();
  await expect(closes).toHaveCount(2);
  await expect(closes.first()).toContainText('Exact');

  // Looked back at, from another day.
  await page.goto(`/dashboard/${business.slug}/sales`);
  const recent = page.getByRole('region', { name: 'Days closed before' });
  await recent.getByRole('link').first().click();
  await expect(closes.first()).toContainText('Exact', { timeout: 30_000 });
});

test('a stylist has no Sales page', async ({ page }) => {
  const business = await seededBusiness();
  await page.goto('/auth/signin');
  await page.locator('#email').fill(DEMO_EMMA_EMAIL);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });
  await expect(page.getByRole('link', { name: 'Sales' })).toHaveCount(0);
  await page.goto(`/dashboard/${business.slug}/sales`);
  await expect(page.locator('[data-sales-day]')).toHaveCount(0);
  const refused = await page.request.post(
    `/api/businesses/${business.id}/till`,
    {
      data: {
        date: '2026-01-05',
        openingFloat: 0,
        paidOut: 0,
        counted: 0,
        expected: 0,
        note: '',
      },
    }
  );
  expect(refused.status()).toBe(403);
});
