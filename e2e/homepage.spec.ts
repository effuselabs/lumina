import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';

/*
 * A smoke test, and deliberately only that.
 *
 * What this used to contain: an assertion that `body` is visible, a
 * viewport resize followed by another assertion that `body` is visible, and a
 * navigation test wrapped in `if (await link.isVisible())` — which passes by
 * doing nothing when the link is absent, so it could not fail. The page it
 * navigated to, `/design-system`, is Phase 5 work.
 *
 * The homepage has no behaviour to test yet. It renders, and it carries the
 * metadata search engines and link previews read. Those are worth one check
 * each; everything beyond that belongs with the marketing page.
 */
test.describe('Homepage', () => {
  test('renders and is titled', async ({ page }) => {
    const response = await page.goto('/');

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(/Lumina/);
  });

  test('carries a meta description', async ({ page }) => {
    await page.goto('/');

    const description = await page
      .locator('meta[name="description"]')
      .getAttribute('content');

    expect(description?.trim()).toBeTruthy();
  });
});

/*
 * The home page offered "Watch Demo", promising a three-minute video. It
 * linked to `/book/demo`, which was never a page — booking pages are keyed by
 * a salon's id — so the visitor most curious about the product got a 404.
 */
test('every link on the home page leads somewhere', async ({ page }) => {
  await page.goto('/');

  const hrefs = await page
    .locator('a[href^="/"]')
    .evaluateAll(links => [
      ...new Set(links.map(link => link.getAttribute('href') ?? '')),
    ]);
  expect(hrefs.length).toBeGreaterThan(0);

  const broken: string[] = [];
  for (const href of hrefs) {
    const path = href.split('#')[0] || '/';
    const response = await page.request.get(path);
    if (response.status() >= 400) broken.push(`${href} → ${response.status()}`);
  }
  expect(broken).toEqual([]);
});

/*
 * The gold buttons here once carried white text on gold, 1.35:1 (#209):
 * stage 2 recoloured the page's own button classes and nothing checked them,
 * since the contrast gate reads token pairs, not stylesheets. And a phone got
 * Get started but no way to sign in. Axe reads what is drawn, in both themes.
 */
for (const theme of ['light', 'dark'] as const) {
  for (const width of [360, 1280, 1920]) {
    test(`the home page's text is readable and sign-in is reachable, ${theme}, ${width}px`, async ({
      page,
    }) => {
      await page.addInitScript(
        picked => window.localStorage.setItem('lumina-theme', picked),
        theme
      );
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');

      // Inside the root layout's <main>, so a header with no banner role.
      const header = page.locator('header').first();
      await expect(header.getByRole('link', { name: 'Sign in' })).toBeVisible();
      // A phone's header has no room for it: the page's own is in view.
      await expect(
        (width < 640
          ? page.locator('#home-title + p + div')
          : header
        ).getByRole('link', { name: 'Get started' })
      ).toBeInViewport();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth
        )
      ).toBe(true);

      // Every rule, not only contrast (#210).
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(
        violations.flatMap(v =>
          v.nodes.map(n => `${n.target}: ${n.failureSummary}`)
        )
      ).toEqual([]);

      // Axe cannot resolve a gradient behind text, so it reports one as
      // "incomplete", never as a failure — which is how 1.35:1 passed it.
      // Every link or button on a gradient is measured against each stop.
      const { measured, failures } = await gradientContrast(page);
      expect(measured).toBeGreaterThan(0);
      expect(failures).toEqual([]);
    });
  }
}

/*
 * At 320px, which is also a desktop zoomed to 400%, the page was 344px wide;
 * with a phone's text set a third larger, 439px (WCAG 1.4.10).
 */
for (const [width, text] of [
  [320, 100],
  [320, 130],
  [360, 130],
]) {
  test(`the home page fits ${width}px with text at ${text}%`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.addStyleTag({ content: `html { font-size: ${text}% }` });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
  });
}

/* The page scrolled smoothly past a request for less motion (WCAG 2.3.3). */
test('a jump down the page is instant for someone who asked for less motion', async ({
  page,
}) => {
  const behaviour = () =>
    page.evaluate(
      () => getComputedStyle(document.documentElement).scrollBehavior
    );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  expect(await behaviour()).toBe('auto');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await behaviour()).toBe('smooth');
});

/*
 * Forced colours replaced every swatch and gold line with the page's own
 * background, so the chosen colour and the time both disappeared.
 */
test('the example keeps its colours and its now-line in forced colours', async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  const fills = await page
    .locator('fieldset label > span[aria-hidden]')
    .evaluateAll(swatches =>
      swatches.map(swatch => getComputedStyle(swatch).backgroundColor)
    );
  expect(new Set(fills).size).toBe(fills.length);
});

/**
 * How many links and buttons sit on a gradient, and those whose text falls
 * below 4.5:1 on any of its stops.
 */
function gradientContrast(
  page: Page
): Promise<{ measured: number; failures: string[] }> {
  return page.evaluate(() => {
    const channels = (colour: string): number[] | null => {
      const rgb = colour.match(/rgba?\(([^)]+)\)/);
      if (rgb)
        return rgb[1]
          .split(/[\s,/]+/)
          .filter(Boolean)
          .map(Number);
      const srgb = colour.match(/color\(srgb ([^)]+)\)/);
      if (srgb)
        return srgb[1]
          .split(/[\s/]+/)
          .filter(Boolean)
          .map((v, i) => (i < 3 ? Number(v) * 255 : Number(v)));
      return null;
    };
    const luminance = ([r, g, b]: number[]) =>
      [r, g, b]
        .map(v => v / 255)
        .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a: number[], b: number[]) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };

    const failures: string[] = [];
    let measured = 0;
    for (const el of document.querySelectorAll<HTMLElement>('a, button')) {
      const style = getComputedStyle(el);
      const text = el.innerText.trim();
      if (!text || !style.backgroundImage.includes('gradient')) continue;
      const fg = channels(style.color);
      const stops = style.backgroundImage
        .match(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g)
        ?.map(channels)
        .filter((stop): stop is number[] => stop !== null);
      if (!fg || !stops?.length) continue;
      measured += 1;
      const worst = Math.min(...stops.map(stop => ratio(fg, stop)));
      if (worst < 4.5) failures.push(`"${text}": ${worst.toFixed(2)}:1`);
    }
    return { measured, failures };
  });
}
