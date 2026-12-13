import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import {
  STEP_TRANSITION_TIMEOUT,
  fillDetails,
  selectOpenDate,
} from './support/booking-page';
import {
  bookableServiceOn,
  nextOpenDate,
  projectIndex,
  seededBusiness,
} from './support/seeded-business';

/*
 * Gold never appears on /book (docs/visual-language.md, #155).
 *
 * Gold is Lumina's accent, and the booking page belongs to the salon: its
 * actions are ink, and the only colour of its own is the salon's preset on
 * the band (stage 5a), which this leaves out. Gold reaches a page by many
 * roads (a `bg-primary`, a focus ring, a `brand-gold` class, a
 * `--lumina-gold` in globals.css), so rather than list the roads, this
 * reads what the browser actually paints: every
 * colour of every element and pseudo-element, at each step of a booking, in
 * both themes, with a keyboard focus ring showing.
 */

/** A colour reads as gold: warm yellow hue, with real chroma, visibly opaque. */
const GOLD = { hueMin: 60, hueMax: 105, chromaMin: 0.05, alphaMin: 0.1 };

/** Every colour the page paints that reads as gold, as `element: property value`. */
function goldOnPage(page: Page): Promise<string[]> {
  return page.evaluate(gold => {
    const PROPERTIES = [
      'color',
      'background-color',
      'background-image',
      'border-top-color',
      'border-right-color',
      'border-bottom-color',
      'border-left-color',
      'outline-color',
      'box-shadow',
      'text-decoration-color',
      'text-shadow',
      'caret-color',
      'fill',
      'stroke',
    ];
    const COLOUR = /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)/g;

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;

    // The browser parses the colour, whatever space it is written in.
    function rgba(colour: string): number[] {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = '#000';
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    }

    function linear(channel: number): number {
      const c = channel / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }

    function isGold(colour: string): boolean {
      const [r, g, b, a] = rgba(colour);
      if (a / 255 < gold.alphaMin) return false;
      const [lr, lg, lb] = [r, g, b].map(linear);
      const l = Math.cbrt(
        0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb
      );
      const m = Math.cbrt(
        0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb
      );
      const s = Math.cbrt(
        0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb
      );
      const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
      const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
      const chroma = Math.hypot(A, B);
      const hue = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
      return (
        chroma >= gold.chromaMin && hue >= gold.hueMin && hue <= gold.hueMax
      );
    }

    function describe(element: Element): string {
      const id = element.id ? `#${element.id}` : '';
      const label =
        element.getAttribute('aria-label') ??
        element.textContent?.trim().slice(0, 40) ??
        '';
      return `<${element.tagName.toLowerCase()}${id}> "${label}"`;
    }

    const found = new Set<string>();
    for (const element of document.querySelectorAll('body, body *')) {
      // The band is the salon's own colour, not Lumina's gold, and the
      // Champagne preset is warm by design: it is held to its own rules in
      // __tests__/design/booking-presets.test.ts.
      if (element.closest('[data-salon-band]')) continue;
      for (const pseudo of [null, '::before', '::after']) {
        const style = getComputedStyle(element, pseudo);
        if (pseudo && style.content === 'none') continue;
        if (style.visibility === 'hidden' || style.display === 'none') continue;
        for (const property of PROPERTIES) {
          const value = style.getPropertyValue(property);
          if (property.startsWith('border') && !value) continue;
          for (const colour of value.match(COLOUR) ?? []) {
            if (isGold(colour)) {
              found.add(
                `${describe(element)}${pseudo ?? ''}: ${property} ${colour}`
              );
            }
          }
        }
      }
    }
    return [...found];
  }, GOLD);
}

/** Check the page as it stands, then again with a keyboard focus ring on it. */
async function expectNoGold(page: Page, step: string): Promise<void> {
  expect(await goldOnPage(page), `gold on /book, ${step}`).toEqual([]);
  // Safari's Tab skips buttons and links unless Option is held, so on WebKit
  // a plain Tab can leave focus nowhere and the ring check proves nothing.
  const webkit = page.context().browser()?.browserType().name() === 'webkit';
  await page.keyboard.press(webkit ? 'Alt+Tab' : 'Tab');
  expect(
    await page.evaluate(() => document.activeElement !== document.body),
    `something has keyboard focus, ${step}`
  ).toBe(true);
  expect(
    await goldOnPage(page),
    `gold on /book, ${step}, focus ring showing`
  ).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`no gold on /book, ${colorScheme}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme });

    const business = await seededBusiness();
    // A day of its own for each theme and project, two to five open days
    // out: booking-loop takes the first two, so no two runs at once compete
    // for one time.
    const date = await nextOpenDate(
      business.id,
      2 + (colorScheme === 'dark' ? 2 : 0) + projectIndex()
    );
    const service = await bookableServiceOn(
      business.id,
      new Date(`${date}T00:00:00Z`).getUTCDay()
    );

    await page.goto(`/book/${business.id}`);
    await expect(
      page.getByRole('heading', { name: 'Choose a service' })
    ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
    await expectNoGold(page, 'services');

    // Added, not chosen: the row's mark and the summary bar draw.
    const add = page.getByRole('button', {
      name: `Add ${service.name} to this visit`,
    });
    await expect(async () => {
      if ((await add.getAttribute('aria-pressed')) !== 'true')
        await add.click();
      await expect(add).toHaveAttribute('aria-pressed', 'true', {
        timeout: 2_000,
      });
    }).toPass({ timeout: 30_000 });
    await expectNoGold(page, 'a service added');
    await page.getByRole('button', { name: 'Choose a time' }).click();

    await expect(
      page.getByRole('heading', { name: 'Choose a time' })
    ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
    await selectOpenDate(page, date);
    const time = page
      .getByRole('button', { name: /^\d{1,2}:\d{2}\s(AM|PM)$/ })
      .last();
    await expect(time).toBeVisible({ timeout: 15_000 });
    await expectNoGold(page, 'times');
    await time.click();

    await expect(
      page.getByRole('heading', { name: 'Your details' })
    ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
    const stamp = String(Date.now());
    await fillDetails(page, {
      firstName: 'Ink',
      lastName: 'Only',
      email: `ink-only-${stamp}@example.test`,
      phone: `555${stamp.slice(-7)}`,
    });
    await page.getByText('Add a note for the salon').click();
    for (const checkbox of await page.getByRole('checkbox').all()) {
      await checkbox.check();
    }
    await expectNoGold(page, 'your details');
    await page.getByRole('button', { name: 'Book appointment' }).click();

    await expect(
      page.getByRole('heading', { name: 'You’re booked' })
    ).toBeVisible({ timeout: 30_000 });
    await expectNoGold(page, 'the ticket');
  });
}
