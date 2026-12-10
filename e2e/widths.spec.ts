import { expect, test } from '@playwright/test';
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
    const paths = ['/auth/signin', '/auth/signup'];
    await signInAsOwner(page);
    const { slug } = await seededBusiness();
    paths.push(
      ...['staff', 'clients', 'services', 'settings', 'welcome'].map(
        screen => `/dashboard/${slug}/${screen}`
      ),
      '/onboarding'
    );

    for (const path of paths) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      expect(overflow, `${path} is wider than the window`).toBeLessThanOrEqual(
        0
      );
    }
  });
}
