import { type Page } from '@playwright/test';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * The parts of a page a screen reader jumps between, and the link that takes
 * a keyboard past the menu. It once went to a <main> that held the menu too,
 * so the next Tab was the thing it skipped (#251).
 */

test.describe.configure({ timeout: 120_000 });

/** Skip link, then Tab: where that lands, and whether it's past the menu. */
async function skipToContent(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await skip.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  return page.evaluate(() => {
    const at = document.activeElement;
    return {
      inHeader: Boolean(
        at?.closest('header')?.matches('header:not(main header)')
      ),
      inContent: Boolean(at?.closest('main#main-content')),
    };
  });
}

test('a visitor’s pages have one main, and a header and footer outside it', async ({
  page,
}) => {
  const { id } = await seededBusiness();
  for (const [path, edges] of [
    ['/', 1],
    [`/book/${id}`, 1],
    ['/auth/signin', 0],
    ['/auth/signup', 0],
    ['/auth/staff-invite', 0],
    ['/booking/some-visit', 0],
  ] as const) {
    await test.step(path, async () => {
      await page.goto(path);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('banner')).toHaveCount(edges);
      await expect(page.getByRole('contentinfo')).toHaveCount(edges);
      await expect(
        page
          .locator('main#main-content h1')
          .or(page.getByRole('banner').locator('h1'))
          .first()
      ).toBeVisible({ timeout: 30_000 });
    });
  }
});

test('the skip link goes past the menu', async ({ page }) => {
  await page.goto('/');
  expect(await skipToContent(page)).toEqual({
    inHeader: false,
    inContent: true,
  });

  await signInAsOwner(page);
  const { slug } = await seededBusiness();
  for (const path of ['', '/clients', '/services', '/staff', '/settings']) {
    await test.step(path || 'today', async () => {
      await page.goto(`/dashboard/${slug}${path}`);
      await expect(page.getByRole('main')).toHaveCount(1);
      await expect(page.getByRole('banner')).toHaveCount(1);
      expect(await skipToContent(page)).toEqual({
        inHeader: false,
        inContent: true,
      });
    });
  }
});

test('an address with nothing at it says so', async ({ page, request }) => {
  const response = await page.goto('/pricng');
  expect(response?.status()).toBe(404);
  await expect(page).toHaveURL(/\/pricng$/);
  await expect(
    page.getByRole('heading', { name: 'There’s no page here' })
  ).toBeVisible();

  const robots = await request.get('/robots.txt');
  expect(robots.headers()['content-type']).toContain('text/plain');
  expect((await request.get('/sitemap.xml')).status()).toBe(404);

  // Somewhere that needs a session still asks for one.
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/auth\/signin/);
});
