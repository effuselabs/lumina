import { type Locator } from '@playwright/test';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * What a fill alone said has to survive Windows' high-contrast themes, and
 * what a dark screen said has to survive paper (#252).
 */

test.describe.configure({ timeout: 120_000 });

const css = (locator: Locator, property: string) =>
  locator.evaluate(
    (element, name) => getComputedStyle(element).getPropertyValue(name),
    property
  );

/** A system colour, as this browser paints it. */
const system = (locator: Locator, colour: string) =>
  locator.evaluate((_, name) => {
    const probe = document.createElement('i');
    probe.style.cssText = `forced-color-adjust: none; color: ${name}`;
    document.body.append(probe);
    const painted = getComputedStyle(probe).color;
    probe.remove();
    return painted;
  }, colour);

test('forced colours keep the now-line, the category and what is chosen', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });

  // The home page draws the calendar's own blocks and now-line.
  await page.goto('/');
  const line = page.locator('[data-now-line] .bg-gold').first();
  await expect(line).toBeVisible();
  const highlight = await system(line, 'Highlight');
  expect(await css(line, 'background-color')).toBe(highlight);
  // The time beside it says what gold on white is too faint to.
  await expect(page.locator('[data-now-line]')).toHaveText(/\d:\d\d/);

  const bars = page.locator('[data-hue-bar]:visible');
  const hues = await bars.evaluateAll(all =>
    all.map(bar => getComputedStyle(bar).backgroundColor)
  );
  expect(new Set(hues).size).toBeGreaterThan(1);

  const business = await seededBusiness();
  await page.goto(`/book/${business.id}`);
  const add = page.getByRole('button', { name: /^Add .* to this visit$/ });
  await expect(async () => {
    await add.first().click();
    await expect(add.first()).toHaveAttribute('aria-pressed', 'true', {
      timeout: 1_000,
    });
  }).toPass({ timeout: 30_000 });
  await page.getByRole('heading', { level: 1 }).click();
  expect(await css(add.first(), 'outline-style')).toBe('solid');
  // The colour eases in.
  await expect.poll(() => css(add.first(), 'outline-color')).toBe(highlight);
  expect(await css(add.nth(1), 'outline-style')).toBe('none');
});

test('a page prints light from the dark theme', async ({ page }) => {
  await page.addInitScript(() =>
    window.localStorage.setItem('lumina-theme', 'dark')
  );
  const business = await seededBusiness();
  await signInAsOwner(page);
  await page.goto(`/dashboard/${business.slug}/sales`);
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('html')).toHaveClass(/dark/);
  const lightness = async () =>
    Math.max(...(await css(heading, 'color')).match(/\d+/g)!.map(Number));

  expect(await lightness()).toBeGreaterThan(200);
  await page.emulateMedia({ media: 'print' });
  expect(await lightness()).toBeLessThan(60);
  expect(await css(page.locator('html'), 'color-scheme')).toBe('light');
});
