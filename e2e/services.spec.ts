import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { DEMO_EMMA_EMAIL, DEMO_PASSWORD } from '../prisma/demo-accounts';
import { signInAsOwner } from './support/sign-in';
import { seededBusiness } from './support/seeded-business';

/**
 * Services (#164): the menu as a price list; a service added from it, kept
 * off the booking page when it's for the desk only, and refused when its
 * length isn't in steps of five; a stylist reads the menu and changes
 * nothing.
 */

const prisma = new PrismaClient();
const NAME = `Menutest ${Date.now().toString().slice(-7)}`;

test.afterAll(async () => {
  await prisma.service.deleteMany({
    where: { name: { startsWith: 'Menutest' } },
  });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

async function openMenu(page: Page, slug: string) {
  await page.goto(`/dashboard/${slug}/services`);
  await expect(page.locator('[data-service]').first()).toBeVisible({
    timeout: 60_000,
  });
}

/** Click until the sheet opens: before hydration a click does nothing. */
async function openSheet(page: Page, click: () => Promise<void>) {
  const sheet = page.locator('[data-service-sheet]');
  await expect(async () => {
    if (!(await sheet.isVisible())) await click();
    await expect(sheet).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  return sheet;
}

test('adds a desk-only service, kept off the booking page', async ({
  page,
}) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  await openMenu(page, business.slug);

  const sheet = await openSheet(page, () =>
    page.getByRole('button', { name: 'Add a service' }).click()
  );
  await sheet.getByLabel('Name').fill(NAME);
  await sheet.getByLabel('Category').fill('Menutest extras');
  await sheet.getByLabel('Price, in $').fill('42.50');

  // Not in steps of five: refused, and the field says so.
  await sheet.getByLabel('Length, in minutes').fill('42');
  await sheet.getByRole('button', { name: 'Add service' }).click();
  await expect(sheet.getByRole('alert')).toHaveText('Use steps of 5 minutes');
  await expect(sheet.getByLabel('Length, in minutes')).toBeFocused();

  await sheet.getByLabel('Length, in minutes').fill('40');
  await sheet
    .getByRole('switch', { name: 'Clients can book it online' })
    .click();
  await sheet.getByRole('button', { name: 'Add service' }).click();
  await expect(sheet).toBeHidden();

  const section = page.locator('[data-menu-section="Menutest extras"]');
  const line = section.locator(`[data-service="${NAME}"]`);
  await expect(line).toContainText('40 min');
  await expect(line).toContainText('$42.50');
  await expect(line).toContainText('Booked at the desk only');

  const saved = await prisma.service.findFirst({
    where: { businessId: business.id, name: NAME },
    select: {
      price: true,
      isOnline: true,
      _count: { select: { staff: true } },
    },
  });
  expect(Number(saved?.price)).toBe(42.5);
  expect(saved?.isOnline).toBe(false);
  expect(saved?._count.staff).toBeGreaterThan(0);

  await page.goto(`/book/${business.id}`);
  await expect(page.locator('main')).toBeVisible();
  await expect(page.getByText(NAME)).toHaveCount(0);
});

test('a stylist reads the menu and changes nothing', async ({ page }) => {
  const business = await seededBusiness();
  await page.goto('/auth/signin');
  await page.locator('#email').fill(DEMO_EMMA_EMAIL);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });

  await openMenu(page, business.slug);
  await expect(page.getByRole('button', { name: 'Add a service' })).toHaveCount(
    0
  );
  await expect(page.locator('[data-service] button')).toHaveCount(0);
});

test('passes axe in both themes, with the sheet open', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate(
      picked => window.localStorage.setItem('lumina-theme', picked),
      theme
    );
    await openMenu(page, business.slug);
    const { violations } = await new AxeBuilder({ page })
      .include('main')
      .analyze();
    expect(
      violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`),
      theme
    ).toEqual([]);
  }
  await openSheet(page, () =>
    page.locator('[data-service] button').first().click()
  );
  const { violations } = await new AxeBuilder({ page })
    .include('[data-service-sheet]')
    .analyze();
  expect(
    violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)
  ).toEqual([]);
});
