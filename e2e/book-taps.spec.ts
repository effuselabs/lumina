import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import {
  chooseService,
  fillDetails,
  firstTime,
  selectOpenDate,
} from './support/booking-page';
import {
  bookableServiceOn,
  nextOpenDate,
  projectIndex,
  seededBusiness,
} from './support/seeded-business';

/*
 * How many taps a booking takes (#158).
 *
 * The page's budget is six for a new client and four for one it remembers.
 * The counts below are what the flow takes today, held exactly, so that any
 * step added to it fails here and has to be argued for, rather than creeping
 * in. A tap is a press on something: a button, a day, a checkbox. Typing
 * into a field is not counted; on a phone the keyboard's autofill fills all
 * four in one.
 */

const BUDGET = { newClient: 6, returning: 4 };

/** Count every press the client makes on the page from here on. */
async function countTaps(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const taps = { count: 0 };
    (window as unknown as { __taps: typeof taps }).__taps = taps;
    document.addEventListener(
      'click',
      event => {
        if (event.isTrusted) taps.count += 1;
      },
      true
    );
  });
}

const taps = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __taps: { count: number } }).__taps.count
  );

test('a booking takes five taps, and three for a client the page remembers', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const business = await seededBusiness();
  // Six open days out and on, one per project: the specs that book before
  // it take the days nearer.
  const date = await nextOpenDate(business.id, 6 + projectIndex());
  const service = await bookableServiceOn(
    business.id,
    new Date(`${date}T00:00:00Z`).getUTCDay()
  );
  await countTaps(page);

  // A new client who wants a particular day: the service, the day, a time,
  // "Remember me", Book.
  await page.goto(`/book/${business.id}`);
  await chooseService(page, service.name);
  // chooseService may tap more than once while the page hydrates; a client
  // on a page that has loaded taps once.
  const hydration = (await taps(page)) - 1;
  await selectOpenDate(page, date);
  const time = page
    .getByRole('button', { name: /^\d{1,2}:\d{2}\s(AM|PM)$/ })
    .last();
  await expect(time).toBeVisible({ timeout: 15_000 });
  await time.click();
  const stamp = String(Date.now());
  await fillDetails(page, {
    firstName: 'Tap',
    lastName: 'Count',
    email: `tap-count-${stamp}@example.test`,
    phone: `555${stamp.slice(-7)}`,
  });
  await page.getByLabel('Remember me on this device').check();
  await page.getByRole('button', { name: 'Book appointment' }).click();
  await expect(
    page.getByRole('heading', { name: 'You’re booked' })
  ).toBeVisible({ timeout: 30_000 });
  const newClient = (await taps(page)) - hydration;
  expect(newClient, `budget ${BUDGET.newClient}`).toBe(5);
  expect(newClient).toBeLessThanOrEqual(BUDGET.newClient);

  // The same client, back: the service, a time on the day the page opens
  // on, Book. Their details are shown, not asked for.
  await page.goto(`/book/${business.id}`);
  await chooseService(page, service.name);
  const settled = (await taps(page)) - 1;
  const again = firstTime(page);
  await expect(again).toBeVisible({ timeout: 15_000 });
  // Late in the day, and a different time for each project, so that two
  // running at once do not both take the last.
  await page
    .getByRole('button', { name: /^\d{1,2}:\d{2}\s(AM|PM)$/ })
    .nth(-1 - projectIndex())
    .click();
  await expect(page.getByText('Not you? Use other details')).toBeVisible();
  await page.getByRole('button', { name: 'Book appointment' }).click();
  await expect(
    page.getByRole('heading', { name: 'You’re booked' })
  ).toBeVisible({ timeout: 30_000 });
  const returning = (await taps(page)) - settled;
  expect(returning, `budget ${BUDGET.returning}`).toBe(3);
  expect(returning).toBeLessThanOrEqual(BUDGET.returning);
});
