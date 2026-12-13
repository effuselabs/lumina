import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';

/*
 * The app's shell (#157): the Glass header with the navigation from 1024px,
 * and below that a Solid header and the Glass tab bar. Its look is held by
 * the shell screenshots in visual.spec.ts; this is whether it works, from a
 * 360px phone to a 1920px monitor.
 */

const WIDTHS = [360, 390, 820, 1023, 1024, 1280, 1920] as const;
const DESKTOP = 1024;

async function openStaff(page: Page, width: number) {
  test.setTimeout(60_000);
  await page.setViewportSize({ width, height: 800 });
  await signInAsOwner(page);
  const { slug } = await seededBusiness();
  // Staff lists every member, so the page is taller than the window.
  await page.goto(`/dashboard/${slug}/staff`);
  await expect(
    page.getByRole('heading', { name: 'Staff', exact: true })
  ).toBeVisible({ timeout: 20_000 });
  return slug;
}

/** Elements the browser is blurring behind: the Glass on screen. */
const glassCount = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll('body *')].filter(node => {
        const style = getComputedStyle(node);
        return (
          style.backdropFilter !== 'none' &&
          style.display !== 'none' &&
          style.visibility !== 'hidden'
        );
      }).length
  );

for (const width of WIDTHS) {
  test.describe(`at ${width}px`, () => {
    test('nothing scrolls sideways, and the navigation is reachable', async ({
      page,
    }) => {
      await openStaff(page, width);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, 'the page is wider than the window').toBeLessThanOrEqual(
        0
      );

      const nav = page.getByRole('navigation', { name: 'Main' });
      await expect(nav).toHaveCount(1);
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Overview' })).toBeVisible();
      if (width >= DESKTOP) {
        await expect(nav.getByRole('link', { name: 'Staff' })).toHaveAttribute(
          'aria-current',
          'page'
        );
      } else {
        // Staff is under More, which says so.
        await expect(nav.getByRole('button', { name: 'More' })).toHaveAttribute(
          'aria-current',
          'page'
        );
      }
    });

    test('Glass stays within its budget, and the chrome stays put', async ({
      page,
    }) => {
      await openStaff(page, width);
      // To the very end, instantly (the page scrolls smoothly otherwise),
      // and again if the list is still growing.
      await expect
        .poll(() =>
          page.evaluate(() => {
            const end = document.documentElement.scrollHeight;
            window.scrollTo({ top: end, behavior: 'instant' });
            return window.scrollY + window.innerHeight >= end - 1;
          })
        )
        .toBe(true);
      const header = page.locator('header').first();
      const headerBox = await header.boundingBox();
      expect(
        Math.abs(headerBox!.y),
        'the header stays at the top'
      ).toBeLessThanOrEqual(1);

      // One Glass surface at every width (the header on desktop, the tab bar
      // below it), never glass on glass.
      expect(await glassCount(page)).toBe(1);

      if (width < DESKTOP) {
        const bar = page.getByRole('navigation', { name: 'Main' });
        const barBox = await bar.boundingBox();
        expect(
          Math.abs(barBox!.y + barBox!.height - 800),
          'the tab bar sits on the bottom edge of the screen'
        ).toBeLessThanOrEqual(1);

        // The end of the page clears the tab bar: scrolled to the end and
        // measured in one step, so nothing can move in between.
        const gap = await page.evaluate(() => {
          window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: 'instant',
          });
          const last = document.querySelector('.dashboard-content')!;
          const bar = [
            ...document.querySelectorAll('nav[aria-label="Main"]'),
          ].at(-1)!;
          const content = last.lastElementChild!.getBoundingClientRect();
          return bar.getBoundingClientRect().top - content.bottom;
        });
        expect(
          gap,
          'the last of the page hides under the tab bar'
        ).toBeGreaterThanOrEqual(-1);
        expect(
          await header.evaluate(node => getComputedStyle(node).backdropFilter)
        ).toBe('none');
      }
    });
  });
}

test.describe('on a phone', () => {
  test('More opens a sheet with the rest, which closes on the way out', async ({
    page,
  }) => {
    const slug = await openStaff(page, 390);
    await page.goto(`/dashboard/${slug}`);
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page'
    );

    await nav.getByRole('button', { name: 'More' }).click();
    const sheet = page.getByRole('dialog', { name: 'More' });
    await expect(sheet).toBeVisible();
    for (const name of ['Services', 'Staff', 'Payments', 'Analytics']) {
      await expect(sheet.getByRole('link', { name })).toBeVisible();
    }
    await sheet.getByRole('link', { name: 'Services' }).click();
    await page.waitForURL(`**/dashboard/${slug}/services`);
    await expect(sheet).toBeHidden();
  });

  test('the calendar counts as Appointments', async ({ page }) => {
    const slug = await openStaff(page, 390);
    await page.goto(`/dashboard/${slug}/appointments/calendar`);
    await expect(
      page
        .getByRole('navigation', { name: 'Main' })
        .getByRole('link', { name: 'Appointments' })
    ).toHaveAttribute('aria-current', 'page');
  });
});

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 1280]) {
    test(`the shell passes axe, ${theme}, ${width}px`, async ({ page }) => {
      await page.addInitScript(
        picked => window.localStorage.setItem('lumina-theme', picked),
        theme
      );
      await openStaff(page, width);
      const { violations } = await new AxeBuilder({ page })
        .include('header')
        .include('nav[aria-label="Main"]')
        .analyze();
      expect(
        violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)
      ).toEqual([]);
    });
  }
}
