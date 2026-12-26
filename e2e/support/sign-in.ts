import type { Page } from '@playwright/test';
import { DEMO_OWNER_EMAIL, DEMO_PASSWORD } from '../../prisma/demo-accounts';

/** Sign in as the seeded owner and wait for the dashboard. */
export async function signInAsOwner(page: Page): Promise<void> {
  await page.goto('/auth/signin');
  await page.locator('#email').fill(DEMO_OWNER_EMAIL);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });
}
