import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { signInAsOwner } from './support/sign-in';
import { seededBusiness } from './support/seeded-business';

/**
 * The ⌘K search (#105): type part of a client's or service's name, pick it,
 * and land on its screen with it open.
 */

const prisma = new PrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

/** The palette, opened from the keyboard; again until hydration hears it. */
async function openPalette(page: Page) {
  const input = page.getByPlaceholder(
    'Find a client, service or stylist, or go to a page'
  );
  await expect(async () => {
    if (!(await input.isVisible())) await page.keyboard.press('Control+k');
    await expect(input).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  return input;
}

test('finds a client and opens them in the client book', async ({ page }) => {
  const business = await seededBusiness();
  const client = await prisma.client.findFirstOrThrow({
    where: { businessId: business.id, lastName: { not: '' } },
    orderBy: { firstName: 'asc' },
    select: { id: true, firstName: true, lastName: true },
  });
  await signInAsOwner(page);
  await page.goto(`/dashboard/${business.slug}`);

  const input = await openPalette(page);
  await input.fill(`${client.firstName} ${client.lastName}`);
  const found = page
    .getByRole('option')
    .filter({ hasText: `${client.firstName} ${client.lastName}` })
    .first();
  await expect(found).toBeVisible({ timeout: 15_000 });
  await found.click();

  await page.waitForURL(/\/clients\?/);
  const sheet = page.locator('[data-client-sheet]');
  await expect(
    sheet.getByRole('heading', {
      name: `${client.firstName} ${client.lastName}`,
    })
  ).toBeVisible({ timeout: 30_000 });
});

test('finds a service and opens it on the menu', async ({ page }) => {
  const business = await seededBusiness();
  const service = await prisma.service.findFirstOrThrow({
    where: { businessId: business.id, isActive: true },
    orderBy: { name: 'asc' },
    select: { name: true },
  });
  await signInAsOwner(page);
  await page.goto(`/dashboard/${business.slug}`);

  const input = await openPalette(page);
  await input.fill(service.name);
  const found = page
    .getByRole('option')
    .filter({ hasText: service.name })
    .first();
  await expect(found).toBeVisible({ timeout: 15_000 });
  await found.click();

  await page.waitForURL(/\/services\?service=/);
  await expect(page.locator('[data-service-sheet]')).toContainText(
    service.name,
    { timeout: 30_000 }
  );
});
