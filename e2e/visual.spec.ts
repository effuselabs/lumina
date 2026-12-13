import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';

/*
 * What the main pages look like, in both themes, at desktop, tablet and phone
 * width.
 *
 * A changed screenshot is not a failure of the code — it is a question: did
 * you mean to change this? Every colour, radius and shadow here comes from
 * `lib/design/tokens.ts`, so a token edit shows up as a diff on every page it
 * reaches, and a diff with no token edit behind it is a regression. Updating
 * the baselines is documented in docs/visual-tests.md.
 *
 * The booking page is drawn from the seed, which is the same salon every time
 * it runs (#112). The dashboard's figures depend on the day as well as the
 * seed, so its cards are compared with the numbers masked (#115).
 */

const THEMES = ['light', 'dark'] as const;
const WIDTHS = [
  { name: 'desktop', width: 1280, height: 800 },
  // Below the header's 1024px breakpoint and above the phone layout: the
  // tab bar at tablet width, which nothing else looks at (#152, #157).
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'phone', width: 390, height: 844 },
] as const;

const PUBLIC_PAGES = [
  { name: 'home', path: '/' },
  { name: 'sign-in', path: '/auth/signin' },
  { name: 'sign-up', path: '/auth/signup' },
] as const;

/** Load a page and wait until nothing about it is still arriving. */
async function settle(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
}

for (const theme of THEMES) {
  for (const size of WIDTHS) {
    test.describe(`${theme}, ${size.name}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.clock.setFixedTime(new Date('2026-06-15T10:00:00-07:00'));
        await page.emulateMedia({ colorScheme: theme });
        // The dashboard opens dark whatever the device says (P3), so each
        // theme is also picked the way a person would pick it; /book still
        // follows the emulated device setting.
        await page.addInitScript(
          picked => window.localStorage.setItem('lumina-theme', picked),
          theme
        );
        await page.setViewportSize({ width: size.width, height: size.height });
      });

      for (const { name, path } of PUBLIC_PAGES) {
        test(name, async ({ page }) => {
          await settle(page, path);
          await expect(page).toHaveScreenshot(
            `${name}-${theme}-${size.name}.png`,
            { fullPage: true }
          );
        });
      }

      test('booking', async ({ page }) => {
        const business = await seededBusiness();
        await settle(page, `/book/${business.id}`);
        // The hours set today's row in bold, and today is the server's, which
        // the clock above cannot move: without this the baseline matched only
        // on the weekday it was taken.
        await page.addStyleTag({
          content: '[data-today] { font-weight: inherit; color: inherit; }',
        });
        await expect(page).toHaveScreenshot(
          `booking-${theme}-${size.name}.png`,
          { fullPage: true }
        );
      });

      test('dashboard', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        await expect(page.locator('.dashboard-main')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        // The heading above the strip is today's date, 37.5px a line: how
        // many lines it wraps to on a phone changes with the weekday. Pin it
        // to one long date so every day of the week lays out alike.
        await page
          .locator('[data-today] h1')
          .evaluate(
            heading => (heading.textContent = 'Wednesday, September 30')
          );

        // The figures strip, not the page: Now and next and the gaps grow
        // and shrink with the time of day CI happens to run. The strip's
        // layout, type and colour are what is compared; the numbers are
        // masked, and pinned by __tests__/lib/calendar/today.test.ts.
        // The figures change with the time of day CI runs, and a long one
        // ("11 h 45 min" of free time) wraps at tablet width and makes the
        // strip taller. They are masked in the image, so pin their text
        // too, and the strip lays out the same at any hour.
        const pinned: Record<string, string> = {
          Visits: '12',
          Arrived: '4',
          'Still to come': '8',
          'Free time': '3 h 15 min',
          Takings: '$1,240.00',
        };
        await page.locator('[data-figure]').evaluateAll((figures, values) => {
          for (const figure of figures) {
            const value = figure.querySelector('dd');
            const label = figure.getAttribute('data-figure') ?? '';
            if (value && label in values) value.textContent = values[label];
          }
        }, pinned);

        // Clipped to the strip's box rounded to whole pixels, not shot as an
        // element: when the strip starts on a half pixel, an element shot
        // rounds outward and takes a row of the page above it, so the image
        // came out 290 or 291px tall from run to run.
        const box = await page.locator('[data-figures]').boundingBox();
        if (!box) throw new Error('The figures strip has no box');
        await expect(page).toHaveScreenshot(
          `today-figures-${theme}-${size.name}.png`,
          {
            clip: {
              x: Math.round(box.x),
              y: Math.round(box.y),
              width: Math.round(box.width),
              height: Math.round(box.height),
            },
            mask: [page.locator('[data-figure] dd:first-of-type')],
          }
        );
      });

      // The shell (#157): the header at every width, and the tab bar where
      // there is one. Each is the same on every dashboard page, so the
      // overview stands for them all.
      test('shell', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        await expect(page.locator('.dashboard-main')).toBeVisible();
        await page.evaluate(() => document.fonts.ready);

        await expect(page.locator('header').first()).toHaveScreenshot(
          `shell-header-${theme}-${size.name}.png`
        );
        const tabBar = page.locator('nav[aria-label="Main"]').last();
        if (size.width < 1024) {
          await expect(tabBar).toHaveScreenshot(
            `shell-tab-bar-${theme}-${size.name}.png`
          );
        } else {
          await expect(tabBar).toBeHidden();
        }
      });

      test('design system', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        await settle(page, '/design-system');
        await expect(page).toHaveScreenshot(
          `design-system-${theme}-${size.name}.png`,
          { fullPage: true }
        );
      });

      // The rota's today column is marked in gold: pinned to one day, so
      // the image is the same whichever day CI runs.
      test('staff', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        const business = await seededBusiness();
        await settle(page, `/dashboard/${business.slug}/staff`);
        await page.addStyleTag({
          content: '.text-ink-gold { color: inherit; font-weight: inherit; }',
        });
        await expect(page).toHaveScreenshot(`staff-${theme}-${size.name}.png`, {
          fullPage: true,
        });
      });

      // The client book's first screen. Visits are seeded relative to
      // today, so each line about them is pinned to one wording.
      test('clients', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        const business = await seededBusiness();
        await settle(page, `/dashboard/${business.slug}/clients`);
        await page.locator('[data-visits]').evaluateAll(lines =>
          lines.forEach(line => {
            line.textContent = '4 visits, last Nov 20 with Emma Chen';
          })
        );
        await page
          .locator('[data-next]')
          .evaluateAll(lines => lines.forEach(line => line.remove()));
        await expect(page).toHaveScreenshot(
          `clients-${theme}-${size.name}.png`
        );
      });

      // The menu's first screen: the seeded services, the same every seed.
      test('services', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        const business = await seededBusiness();
        await settle(page, `/dashboard/${business.slug}/services`);
        await expect(page).toHaveScreenshot(
          `services-${theme}-${size.name}.png`
        );
      });

      // Settings (#162): the form and the brand try-on's two phones, which
      // draw the seeded salon's band, logo and menu.
      test('settings', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        const business = await seededBusiness();
        await settle(page, `/dashboard/${business.slug}/settings`);
        // The link carries the salon's id, which every seed mints afresh.
        await expect(page).toHaveScreenshot(
          `settings-${theme}-${size.name}.png`,
          { fullPage: true, mask: [page.locator('[data-booking-link]')] }
        );
      });

      // Onboarding's first question, with the name sign-up passed along,
      // and where it ends (#164): the booking link and the try-on, drawn
      // for the seeded salon, whose menu is full, so no "Add your menu".
      test('onboarding', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        await settle(page, '/onboarding?salon=Northside%20Cuts');
        await expect(
          page.getByRole('button', { name: 'Continue' })
        ).toBeEnabled();
        await expect(page).toHaveScreenshot(
          `onboarding-${theme}-${size.name}.png`
        );
      });

      test('welcome', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        const business = await seededBusiness();
        await settle(page, `/dashboard/${business.slug}/welcome`);
        await expect(page).toHaveScreenshot(
          `welcome-${theme}-${size.name}.png`,
          { fullPage: true, mask: [page.locator('[data-booking-link]')] }
        );
      });

      // Stage 3's overlays, open: the sheet over the page and the palette
      // with a group highlighted. The rest of the page is the scrim's.
      test('bottom sheet and command palette', async ({ page }) => {
        test.setTimeout(60_000);
        await signInAsOwner(page);
        await settle(page, '/design-system');

        await page.getByRole('button', { name: 'Open sheet' }).click();
        const sheet = page.getByRole('dialog', { name: 'Add a walk-in' });
        await expect(sheet).toBeVisible();
        await expect(page).toHaveScreenshot(`sheet-${theme}-${size.name}.png`);
        await page.keyboard.press('Escape');
        await expect(sheet).toBeHidden();

        await page.keyboard.press('ControlOrMeta+k');
        await expect(
          page.getByRole('dialog', { name: 'Search Lumina' })
        ).toBeVisible();
        await expect(page).toHaveScreenshot(
          `command-palette-${theme}-${size.name}.png`
        );
      });
    });
  }
}
