import type { Page } from '@playwright/test';
import { STEP_TRANSITION_TIMEOUT, firstTime } from './support/booking-page';
import { seededBusiness } from './support/seeded-business';
import { expect, test } from './support/test';

/**
 * On a phone, each step of booking starts at its top, wherever the last one
 * was scrolled to (#286). Choosing a service far down the list used to leave
 * the next step's heading at the foot of the screen, with the times below it.
 */

test.use({ viewport: { width: 390, height: 664 } });

async function expectAtTop(page: Page, name: string) {
  const heading = page.getByRole('heading', { name });
  await expect(heading).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
  await expect(heading).toBeFocused();
  await expect
    .poll(async () => (await heading.boundingBox())?.y ?? -1, {
      message: `“${name}” is in the top half of the screen`,
    })
    .toBeLessThan(664 / 2);
  // And it stays there: long enough for a scroll left running to show.
  await page.waitForTimeout(500);
  expect((await heading.boundingBox())!.y).toBeGreaterThanOrEqual(0);
}

test('each step starts at its top on a phone', async ({ page }) => {
  const business = await seededBusiness();
  await page.goto(`/book/${business.id}`);
  const services = page.getByRole('button', { name: /, \$[\d,.]+$/ });
  const last = services.last();
  await expect(async () => {
    await last.click();
    await expect(
      page.getByRole('heading', { name: 'Choose a time' })
    ).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await expectAtTop(page, 'Choose a time');

  // Tomorrow or later: a day with a time on it, and its last one.
  const next = page.getByRole('button', { name: /^Next free day/ });
  await expect(firstTime(page).or(next).first()).toBeVisible({
    timeout: 15_000,
  });
  if (await next.isVisible()) await next.click();
  await expect(firstTime(page)).toBeVisible({ timeout: 15_000 });
  // Pressed while the page is still gliding, which mustn't carry on after.
  await page
    .getByRole('button', { name: /^\d{1,2}:\d{2}\s(AM|PM)$/ })
    .last()
    .evaluate((time: HTMLElement) => {
      window.scrollBy({ top: 300, behavior: 'smooth' });
      time.click();
    });
  await expectAtTop(page, 'Your details');

  // Back up the flow, from the foot of the page.
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })
  );
  await page.getByRole('button', { name: 'Change', exact: true }).click();
  await expectAtTop(page, 'Choose a time');
});
