import { expect, test } from './support/test';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';

/**
 * Stage 5g's done-when (#164): nothing scrolls sideways from a 360px phone
 * to a 1920px monitor, on every screen the stage rebuilt and on the ones
 * around them. The shell's own widths are in shell.spec.ts.
 */

const WIDTHS = [360, 820, 1920] as const;

for (const width of WIDTHS) {
  test(`the rebuilt screens fit at ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 800 });
    const fits = async (path: string) => {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, `${path} is wider than the window`).toBeLessThanOrEqual(
        0
      );
    };

    // Before signing in: afterwards sign-in leaves for the dashboard by
    // itself, sometimes in the middle of being measured.
    await fits('/auth/signin');
    await fits('/auth/signup');

    await signInAsOwner(page);
    const { slug } = await seededBusiness();
    for (const screen of [
      'sales',
      'staff',
      'clients',
      'services',
      'settings',
      'welcome',
    ]) {
      await fits(`/dashboard/${slug}/${screen}`);
    }
    await fits('/onboarding');
  });
}
