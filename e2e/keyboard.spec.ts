import { type Locator, type Page } from '@playwright/test';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * Getting around without a mouse: every panel gives the keyboard back to
 * whatever opened it, and every page says which one it is in its title, which
 * is what a screen reader announces and what tells three open tabs apart.
 */

test.describe.configure({ timeout: 120_000 });

/** Enter until the panel opens: before hydration a key does nothing. */
async function openWithEnter(page: Page, opener: Locator): Promise<Locator> {
  const panel = page.getByRole('dialog');
  await expect(opener).toBeVisible({ timeout: 60_000 });
  await expect(async () => {
    if (!(await panel.isVisible())) await opener.press('Enter');
    await expect(panel).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  return panel;
}

test('a panel gives the keyboard back to what opened it', async ({ page }) => {
  await signInAsOwner(page);
  const { slug } = await seededBusiness();

  for (const [path, opener] of [
    ['services', page.locator('[data-service]').nth(3).getByRole('button')],
    ['clients', page.locator('[data-client]').nth(3).getByRole('button')],
    ['staff', page.getByRole('button', { name: 'Invite a stylist' })],
  ] as const) {
    await test.step(path, async () => {
      await page.goto(`/dashboard/${slug}/${path}`);
      const panel = await openWithEnter(page, opener);
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(opener).toBeFocused();
    });
  }
});

test('booking from the palette ends back at Search', async ({ page }) => {
  await signInAsOwner(page);
  const search = page.getByRole('button', { name: /^search/i });
  await openWithEnter(page, search);
  await page.keyboard.type('new appointment');
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'New appointment' });
  await expect(sheet).toBeVisible({ timeout: 30_000 });

  await page.keyboard.press('Escape');

  await expect(sheet).toBeHidden();
  await expect(search).toBeFocused();
});

test('every page is titled, with the salon it belongs to', async ({ page }) => {
  await signInAsOwner(page);
  const { slug, name } = await seededBusiness();
  for (const [path, title] of [
    ['', 'Today'],
    ['/appointments/calendar', 'Calendar'],
    ['/clients', 'Clients'],
    ['/settings', 'Settings'],
  ]) {
    await page.goto(`/dashboard/${slug}${path}`);
    await expect(page).toHaveTitle(`${title} | ${name}`);
  }
});

test('sign-in reads an error out with its field', async ({ page }) => {
  await page.goto('/auth/signin');
  const email = page.getByLabel('Email');
  await expect(email).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription(/enter your email/i);
  await expect(page).toHaveTitle('Sign in | Lumina');
});
