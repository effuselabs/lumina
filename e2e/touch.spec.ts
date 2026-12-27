import { type Page, devices } from '@playwright/test';
import { chooseService, selectOpenDate } from './support/booking-page';
import {
  bookableServiceOn,
  nextOpenDate,
  seededBusiness,
} from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * Every control reaches 44px where the pointer is a finger (#252): the
 * booking page on a client's phone, and every screen the front desk's tablet
 * shows. A control counts with the label that also presses it. Left out:
 * links in running text (WCAG 2.5.8 leaves them out too), and the calendar's
 * grid, where a height is a length of time and "New appointment" does the
 * same.
 */

const TARGET = 44;
const { hasTouch, isMobile } = devices['iPhone 12'];
test.use({ hasTouch, isMobile, viewport: { width: 390, height: 844 } });
test.describe.configure({ timeout: 240_000 });

/** Each control a finger would miss, by its size, kind and words. */
function tooSmall(page: Page) {
  return page.evaluate(target => {
    const small = new Set<string>();
    const controls = document.querySelectorAll<HTMLElement>(
      'button, a[href], input:not([type=hidden]), select, textarea, summary'
    );
    for (const control of controls) {
      if (control.closest('[data-calendar-grid], [aria-hidden=true]')) continue;
      if (
        control.tagName === 'A' &&
        getComputedStyle(control).display === 'inline'
      )
        continue;
      const box = control.getBoundingClientRect();
      if (!control.checkVisibility({ visibilityProperty: true })) continue;
      if (box.width === 0 || box.bottom < 0) continue;
      const tap = getComputedStyle(control, '::after');
      const label = (control as HTMLInputElement).labels?.[0];
      const around = label?.getBoundingClientRect();
      const height = Math.max(
        box.height,
        around?.height ?? 0,
        tap.position === 'absolute' ? parseFloat(tap.height) || 0 : 0
      );
      // The skip link is off the page until it has focus.
      if (height <= 1 || height >= target - 0.5) continue;
      small.add(
        `${Math.round(box.width)}x${Math.round(height)} ${control.tagName.toLowerCase()} “${(control.getAttribute('aria-label') || control.innerText || control.id).trim().slice(0, 40)}”`
      );
    }
    return [...small];
  }, TARGET);
}

test('on the booking page', async ({ page }) => {
  const business = await seededBusiness();
  const date = await nextOpenDate(business.id, 3);
  const service = await bookableServiceOn(
    business.id,
    new Date(`${date}T00:00:00Z`).getUTCDay()
  );
  await page.goto(`/book/${business.id}`);
  await expect(
    page.getByRole('heading', { name: 'Choose a service' })
  ).toBeVisible();
  expect(await tooSmall(page), 'services').toEqual([]);
  await chooseService(page, service.name);
  await selectOpenDate(page, date);
  const time = page
    .getByRole('button', { name: /^\d{1,2}:\d{2}\s(AM|PM)/ })
    .first();
  await expect(time).toBeVisible({ timeout: 20_000 });
  expect(await tooSmall(page), 'times').toEqual([]);
  await time.click();
  await expect(
    page.getByRole('heading', { name: 'Your details' })
  ).toBeVisible();
  expect(await tooSmall(page), 'details').toEqual([]);
});

test('on every dashboard screen', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  for (const path of [
    '',
    '/appointments/calendar',
    '/clients',
    '/services',
    '/staff',
    '/sales',
    '/analytics',
    '/settings',
  ]) {
    await page.goto(`/dashboard/${business.slug}${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({
      timeout: 60_000,
    });
    expect.soft(await tooSmall(page), path || 'Today').toEqual([]);
  }
});

test('in the booking sheet', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  await page.goto(`/dashboard/${business.slug}/appointments/calendar`);
  const sheet = page.getByRole('dialog');
  await expect(async () => {
    await page.getByRole('button', { name: 'New appointment' }).click();
    await expect(sheet).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
  const someoneNew = sheet.getByRole('button', { name: 'Someone new' });
  await expect(someoneNew).toBeVisible({ timeout: 20_000 });
  expect.soft(await tooSmall(page), 'opened').toEqual([]);
  await someoneNew.click();
  expect.soft(await tooSmall(page), 'someone new').toEqual([]);
});

test('on the way in', async ({ page }) => {
  for (const path of [
    '/',
    '/auth/signin',
    '/auth/signup',
    '/auth/forgot-password',
    '/auth/reset-password',
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect.soft(await tooSmall(page), path).toEqual([]);
  }
});
