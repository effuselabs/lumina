import { expect, test } from './support/test';
import { DEMO_OWNER_EMAIL } from '../prisma/demo-accounts';
import { seededBusiness } from './support/seeded-business';

/*
 * First Light on the page and in the files other software fetches (#157).
 */

test.describe('the brand files', () => {
  for (const [path, type] of [
    ['/icon.svg', 'image/svg+xml'],
    ['/favicon.ico', 'image/x-icon'],
    ['/apple-icon.png', 'image/png'],
    ['/opengraph-image.png', 'image/png'],
  ] as const) {
    test(`${path} is served to a visitor with no session`, async ({
      request,
    }) => {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain(type);
    });
  }

  test('every page links the icons and the social preview', async ({
    page,
  }) => {
    await page.goto('/auth/signin');
    // Not only <head>: Next may stream metadata in after the body starts.
    const head = page.locator('html');
    await expect(
      head.locator('link[rel="icon"][href^="/icon.svg"]')
    ).toHaveCount(1);
    await expect(
      head.locator('link[rel="apple-touch-icon"][href^="/apple-icon.png"]')
    ).toHaveCount(1);
    await expect(
      head.locator('meta[property="og:image"][content*="/opengraph-image.png"]')
    ).toHaveCount(1);
  });
});

test("a salon's booking link never previews with Lumina's image", async ({
  page,
}) => {
  const business = await seededBusiness();
  await page.goto(`/book/${business.id}`);
  await expect(
    page.locator('meta[property="og:title"]').first()
  ).toHaveAttribute('content', business.name);
  await expect(
    page.locator('meta[property="og:image"][content*="/opengraph-image.png"]')
  ).toHaveCount(0);

  // Its own card instead (#162), drawn for the salon.
  const card = page
    .locator(
      `meta[property="og:image"][content*="/book/${business.id}/opengraph-image"]`
    )
    .first();
  const url = await card.getAttribute('content');
  const image = await page.request.get(url ?? '');
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/png');
});

test.describe('the sign-in sunrise', () => {
  test('plays once and is over within 800 ms', async ({ page }) => {
    await page.goto('/auth/signin');
    const mark = page.getByRole('img', { name: 'Lumina' });
    await expect(mark).toBeVisible();

    // Read from the styles, not the running animations, which a slow runner
    // may already have finished: the mark's end by 800 ms after the page
    // starts them, the form's pieces by then after they arrive, and none
    // repeats.
    await expect(page.locator('#email')).toBeVisible();
    const timings = await page.evaluate(() => {
      const ms = (value: string) =>
        value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000;
      return [
        ...document.querySelectorAll('svg[aria-label="Lumina"] *'),
        ...document.querySelectorAll('[class*="animate-reveal"]'),
      ]
        .map(node => getComputedStyle(node))
        .filter(style => style.animationName !== 'none')
        .map(style => ({
          end: ms(style.animationDelay) + ms(style.animationDuration),
          iterations: style.animationIterationCount,
        }));
    });
    // The horizon, the sun, and the form's five pieces (the shared-device
    // box, #163, is the fifth).
    expect(timings).toHaveLength(7);
    for (const { end, iterations } of timings) {
      expect(iterations).toBe('1');
      expect(end).toBeLessThanOrEqual(800);
    }
  });

  test('under reduced motion, the mark is simply there', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/auth/signin');
    const mark = page.getByRole('img', { name: 'Lumina' });
    await expect(mark).toBeVisible();
    await expect(page.locator('#email')).toBeVisible();

    const running = await mark.evaluate(
      svg => svg.getAnimations({ subtree: true }).length
    );
    expect(running).toBe(0);
  });

  test('never holds the form back', async ({ page }) => {
    await page.goto('/auth/signin');
    // Typing straight away works: the fade is opacity alone.
    await page.locator('#email').fill(DEMO_OWNER_EMAIL);
    await expect(page.locator('#email')).toHaveValue(DEMO_OWNER_EMAIL);
  });
});
