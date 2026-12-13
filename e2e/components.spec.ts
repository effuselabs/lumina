import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { signInAsOwner } from './support/sign-in';

/*
 * The components stage 3 adds (#156), driven by keyboard on the design-system
 * page and checked with axe while each one is open, in both themes. Their
 * look is held by the screenshots in visual.spec.ts; this is whether a person
 * without a mouse, or with a screen reader, can use them.
 */

/**
 * axe over what is open now, the open component included, once it has
 * finished fading in. axe measures contrast against whatever opacity an
 * overlay has reached: the palette failed it now and then on
 * a slow runner, part way through its entrance.
 */
async function expectNoViolations(page: Page, include: string) {
  await page
    .locator(include)
    .first()
    .evaluate(element =>
      Promise.all(
        element
          .getAnimations({ subtree: true })
          // Fades only: axe's contrast is what opacity spoils, and the
          // undo toast's countdown line runs for the whole undo window.
          .filter(animation =>
            animation instanceof CSSTransition
              ? animation.transitionProperty === 'opacity'
              : animation.effect instanceof KeyframeEffect &&
                animation.effect
                  .getKeyframes()
                  .some(frame => 'opacity' in frame)
          )
          .map(animation => animation.finished)
      )
    );
  const { violations } = await new AxeBuilder({ page })
    .include(include)
    .analyze();
  expect(
    violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)
  ).toEqual([]);
}

const section = '[aria-labelledby="stage-three-heading"]';

/**
 * On screen, not merely visible: an overlay placed against the page rather
 * than the viewport is "visible" to Playwright while sitting thousands of
 * pixels away, which is what the body's layout containment did.
 */
async function expectInViewport(page: Page, name: string) {
  const dialog = page.getByRole('dialog', { name });
  const height = page.viewportSize()?.height ?? 0;
  // Polled, because the sheet slides in from below the edge.
  await expect
    .poll(async () => {
      const box = await dialog.boundingBox();
      return !!box && box.y >= 0 && box.y + box.height <= height + 1;
    })
    .toBe(true);
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`stage 3 components, ${theme}`, () => {
    test.beforeEach(async ({ page }) => {
      test.setTimeout(60_000);
      await page.addInitScript(
        picked => window.localStorage.setItem('lumina-theme', picked),
        theme
      );
      await signInAsOwner(page);
      await page.goto('/design-system');
      await page.locator(section).scrollIntoViewIfNeeded();
    });

    test('the section itself passes axe', async ({ page }) => {
      await expectNoViolations(page, section);
    });

    test('the bottom sheet traps focus and closes on Escape', async ({
      page,
    }) => {
      const trigger = page.getByRole('button', { name: 'Open sheet' });
      await trigger.focus();
      await page.keyboard.press('Enter');

      const sheet = page.getByRole('dialog', { name: 'Add a walk-in' });
      await expect(sheet).toBeVisible();
      await expectInViewport(page, 'Add a walk-in');
      await expect(page.getByLabel('Name')).toBeFocused();
      await expectNoViolations(page, '[role="dialog"]');

      // Focus cycles inside the sheet.
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      await expect(page.getByLabel('Name')).toBeFocused();

      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    test('the command palette opens on the shortcut and runs a command', async ({
      page,
    }) => {
      await page.keyboard.press('ControlOrMeta+k');
      const palette = page.getByRole('dialog', { name: 'Search Lumina' });
      await expect(palette).toBeVisible();
      await expectInViewport(page, 'Search Lumina');
      await expect(page.getByRole('combobox')).toBeFocused();
      await expectNoViolations(page, '[role="dialog"]');

      await page.keyboard.type('clie');
      await expect(page.getByRole('option')).toHaveText([
        'Clients',
        'New client',
      ]);
      await page.getByRole('combobox').fill('zzz');
      await expect(page.getByText('Nothing matches that.')).toBeVisible();

      await page.getByRole('combobox').fill('');
      await page.keyboard.press('ArrowDown');
      await expect(
        page.getByRole('option', { name: 'Clients' })
      ).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('Enter');
      await expect(palette).toBeHidden();
      await expect(page.getByText('Clients', { exact: true })).toBeVisible();
    });

    test('the popover opens from the keyboard and returns focus', async ({
      page,
    }) => {
      const trigger = page.getByRole('button', { name: 'Buffer time' });
      await trigger.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByLabel('Minutes')).toBeFocused();
      await expectNoViolations(page, '[role="dialog"]');
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    });

    test('the tooltip names its icon on focus', async ({ page }) => {
      await page.getByRole('button', { name: 'Settings' }).focus();
      await expect(page.getByRole('tooltip')).toHaveText('Settings');
    });

    test('toggles and radios move with the arrow keys', async ({ page }) => {
      const week = page.getByRole('radio', { name: 'Week' });
      await week.focus();
      await page.keyboard.press('ArrowRight');
      await expect(page.getByRole('radio', { name: 'Month' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('radio', { name: 'Month' })).toHaveAttribute(
        'data-state',
        'on'
      );

      const first = page.getByRole('radio', { name: 'A day before' });
      await first.focus();
      // Radix checks the radio that focus lands on while an arrow key is
      // down, and moves focus a tick after the keydown, so the key is held
      // the way a finger holds it rather than tapped in a single event.
      await page.keyboard.down('ArrowDown');
      await expect(
        page.getByRole('radio', { name: 'Two hours before' })
      ).toBeChecked();
      await page.keyboard.up('ArrowDown');
    });

    test('the collapsible says whether it is open', async ({ page }) => {
      const trigger = page.getByRole('button', { name: 'Cancellation policy' });
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
      await trigger.focus();
      await page.keyboard.press('Enter');
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByText(/Cancel up to 24 hours/)).toBeVisible();
    });

    test('a cancelled appointment can be undone', async ({ page }) => {
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
      await expect(page.getByText('Maya, 2:30 PM (cancelled)')).toBeVisible();
      await expect(page.getByText('Appointment cancelled')).toBeVisible();
      await expectNoViolations(page, '[data-sonner-toaster]');

      await page.getByRole('button', { name: 'Undo' }).click();
      await expect(
        page.getByText('Maya, 2:30 PM cut and colour')
      ).toBeVisible();
      await expect(page.getByText('Appointment cancelled')).toBeHidden();
    });
  });
}
