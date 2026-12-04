import { type Page, expect, test } from '@playwright/test';
import {
  STEP_TRANSITION_TIMEOUT,
  selectOpenDate,
} from './support/booking-page';
import {
  bookableServiceOn,
  nextOpenDate,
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
    const date = await nextOpenDate(business.id);
    const service = await bookableServiceOn(
      business.id,
      new Date(`${date}T00:00:00Z`).getUTCDay()
    );

    await page.goto(`/book/${business.id}`);
    await expect(
      page.getByRole('heading', { name: /select your services/i })
    ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
    await expectNoGold(page, 'services');

    // A selected service draws its own card and the summary above the list.
    const serviceButton = page.getByRole('button', {
      name: `Add Service: ${service.name}`,
      exact: true,
    });
    const continueButton = page.getByRole('button', { name: /^continue/i });
    await expect(async () => {
      if (await continueButton.isDisabled()) await serviceButton.click();
      await expect(continueButton).toBeEnabled({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expectNoGold(page, 'a service selected');
    await continueButton.click();

    await expect(page.getByText(/date & time|choose a time/i)).toBeVisible({
      timeout: STEP_TRANSITION_TIMEOUT,
    });
    await selectOpenDate(page, date);
    const firstSlot = page
      .getByRole('button', { name: /\d{1,2}:\d{2}\s*(am|pm)/i })
      .first();
    await expect(firstSlot).toBeVisible({ timeout: 15_000 });
    await firstSlot.click();
    await expectNoGold(page, 'a time selected');
    await page.getByRole('button', { name: /^continue/i }).click();

    await expect(page.getByText(/your information/i)).toBeVisible({
      timeout: STEP_TRANSITION_TIMEOUT,
    });
    await page.getByRole('textbox', { name: /first name/i }).fill('Ink');
    await page.getByRole('textbox', { name: /last name/i }).fill('Only');
    await page
      .getByRole('textbox', { name: /email/i })
      .fill('ink.only@example.com');
    await page.getByRole('textbox', { name: /phone/i }).fill('5555550123');
    for (const checkbox of await page.getByRole('checkbox').all()) {
      await checkbox.check();
    }
    await expectNoGold(page, 'your information');
    await page
      .getByRole('button', { name: /continue to confirmation/i })
      .click();

    await expect(page.getByText(/review your booking/i)).toBeVisible({
      timeout: STEP_TRANSITION_TIMEOUT,
    });
    await expectNoGold(page, 'review');
  });
}
