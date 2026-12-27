import { PrismaClient } from '@prisma/client';
import type { Page } from '@playwright/test';
import { DateTime } from 'luxon';
import { COUNTRIES } from '../lib/onboarding/places';
import { bookFirstSlot } from './support/booking-page';
import { expect, newContext, test } from './support/test';

/**
 * A WHOLE DAY, on a salon that has just signed up (#280).
 *
 * What finishes stage 2 of Phase 7: nothing here is seeded, and nothing is
 * done but by what is on screen. The database is opened only to clear up.
 * The demo salon's sales and finished visits come from its seed, which is
 * how the screens that should have made them went missing without a test
 * noticing.
 *
 * One client books online, one by phone, one walks in. The phone client asks
 * to come sooner, is moved, and never shows. The walk-in is seen, and pays
 * part in cash and part by card, with a tip. Then the day's total, and the
 * till.
 */

const prisma = new PrismaClient();
test.afterAll(() => prisma.$disconnect());

/** What the visit costs, and how it is paid. */
const PRICE = '45';
const TOTAL = '47.25'; // with 5% tax
const IN_CASH = '20.00';
const BY_CARD = '27.25';
const TIP = '5.00';
const DAY_TOTAL = '52.25';

/**
 * Somewhere it is morning, whenever this runs: the day has begun, and an
 * online client can still book for later in it. Between them the zones
 * onboarding offers cover the clock.
 */
function whereItIsMorning() {
  for (const country of COUNTRIES) {
    for (const zone of country.zones) {
      const { hour } = DateTime.now().setZone(zone.id);
      if (hour >= 6 && hour < 14) return { country, zone: zone.id };
    }
  }
  throw new Error('It is morning nowhere that onboarding offers.');
}

/** Go somewhere by the menu: the header's, or the phone's bar and its More. */
async function goTo(page: Page, place: string, title = place) {
  const menu = page.getByRole('navigation', { name: 'Main' });
  const link = menu.getByRole('link', { name: place, exact: true });
  await expect(async () => {
    if (await link.isVisible()) {
      await link.click();
    } else {
      const more = page.getByRole('dialog', { name: 'More' });
      if (!(await more.isVisible())) {
        await menu.getByRole('button', { name: 'More' }).click();
      }
      await more.getByRole('link', { name: place }).click({ timeout: 5_000 });
    }
    await expect(page).toHaveTitle(new RegExp(`^${title} `), {
      timeout: 20_000,
    });
  }).toPass({ timeout: 60_000 });
}

/** Click until something opens: before hydration, a click does nothing. */
async function open(
  page: Page,
  button: string,
  opened: ReturnType<Page['locator']>
) {
  await expect(async () => {
    if (!(await opened.isVisible())) {
      await page.getByRole('button', { name: button }).first().click();
    }
    await expect(opened).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
}

test('a new salon signs up and runs its first day', async ({
  page,
  browser,
}) => {
  // Every screen in the product, most of them compiled as they open.
  test.setTimeout(480_000);
  page.setDefaultTimeout(60_000);

  const stamp = `${Date.now()}${test.info().parallelIndex}`;
  const email = `whole-day-${stamp}@example.test`;
  const salonName = `Whole Day ${stamp}`;
  const { country, zone } = whereItIsMorning();
  const now = () => DateTime.now().setZone(zone);
  const today = now();
  const online = {
    firstName: 'Olive',
    lastName: 'Online',
    email: `olive-${stamp}@example.test`,
    phone: `555${stamp.slice(-7)}`,
  };

  try {
    // ---- The night before: sign up, and set the salon up.
    await page.goto('/auth/signup');
    await page.locator('#name').fill('Avery Quinn');
    await page.locator('#email').fill(email);
    await page.locator('#businessName').fill(salonName);
    await page.locator('#password').fill(`whole-day-${stamp}`);
    await page.getByRole('button', { name: /create account/i }).click();
    await page.waitForURL(/\/onboarding/, { timeout: 30_000 });

    const next = page.getByRole('button', { name: /^continue$/i });
    await expect(page.getByLabel('Salon name')).toHaveValue(salonName, {
      timeout: 20_000,
    });
    await next.click();

    await page.getByLabel('Country').selectOption(country.code);
    await page.getByLabel('Time zone').selectOption(zone);
    await page.getByLabel('Street address').fill('100 Day Street');
    await page.getByLabel('City').fill('Springfield');
    await page.getByLabel(country.regionLabel).fill('MB');
    await page.getByLabel(country.postalLabel).fill('10001');
    await next.click();

    // Open today, early and late, whatever day it is.
    const weekday = today.toFormat('cccc');
    const openToday = page.getByRole('switch', { name: `Open on ${weekday}` });
    if (!(await openToday.isChecked())) await openToday.click();
    await page.getByLabel(`${weekday} opens`).fill('06:00');
    await page.getByLabel(`${weekday} closes`).fill('23:00');
    await next.click();
    await page.getByRole('button', { name: /^create the salon$/i }).click();
    await page.waitForURL(/\/dashboard\/[^/]+\/welcome$/, { timeout: 60_000 });
    const bookingPath = (
      await page.locator('[data-booking-link]').textContent()
    )?.match(/\/book\/([\w-]+)/)?.[1];
    expect(bookingPath, 'the welcome page gives the booking link').toBeTruthy();

    // A service, a tax and a second stylist.
    await page.getByRole('link', { name: /^add services$/i }).click();
    const serviceSheet = page.locator('[data-service-sheet]');
    await open(page, 'Add a service', serviceSheet);
    await serviceSheet.getByLabel('Name').fill('Signature Cut');
    await serviceSheet.getByLabel(/^price/i).fill(PRICE);
    await serviceSheet.getByLabel(/^length/i).fill('45');
    await serviceSheet.getByRole('button', { name: /^add service$/i }).click();
    await expect(serviceSheet).toBeHidden({ timeout: 15_000 });

    await goTo(page, 'Settings');
    const taxSheet = page.locator('[data-tax-sheet]');
    await open(page, 'Add a tax', taxSheet);
    await taxSheet.getByLabel('Name').fill('GST');
    await taxSheet.getByLabel('Rate, in %').fill('5');
    await taxSheet.getByRole('button', { name: 'Add tax' }).click();
    await expect(taxSheet).toBeHidden({ timeout: 30_000 });

    await goTo(page, 'Staff');
    const stylistSheet = page.getByRole('dialog', { name: 'Add a stylist' });
    await open(page, 'Add a stylist', stylistSheet);
    await stylistSheet.getByLabel('Name').fill('Robin');
    await stylistSheet.getByRole('button', { name: 'Add stylist' }).click();
    // The next thing tapped is the menu, which on a phone is where a message
    // like this one used to sit.
    await expect(page.getByText('Robin is on the calendar')).toBeVisible({
      timeout: 30_000,
    });

    // ---- Opening. A client books online, for later today.
    const theirs = await newContext(browser, {
      baseURL: test.info().project.use.baseURL,
    });
    try {
      await bookFirstSlot(await theirs.newPage(), {
        businessId: bookingPath!,
        serviceName: 'Signature Cut',
        isoDate: today.toISODate()!,
        client: online,
      });
    } finally {
      await theirs.close();
    }

    // ---- The phone rings: Petra, with Robin, the last time today.
    const desk = page.getByRole('dialog', { name: 'New appointment' });
    const times = desk
      .getByRole('group', { name: /^(Morning|Afternoon|Evening)$/ })
      .getByRole('button');
    const book = async (stylist: string, time: 'first' | 'last') => {
      await desk.getByText('Signature Cut', { exact: true }).click();
      await desk.getByText(stylist, { exact: true }).click();
      await desk
        .getByRole('button', { name: today.toFormat('cccc, LLLL d') })
        .click();
      await times[time]().click();
      await desk.getByRole('button', { name: 'Book appointment' }).click();
      await expect(desk).toBeHidden({ timeout: 30_000 });
    };
    await goTo(page, 'Appointments', 'Calendar');
    await open(page, 'New appointment', desk);
    await desk.getByLabel('Find a client by name or phone').fill('Petra Phone');
    await desk.getByRole('button', { name: /^New client: Petra/ }).click();
    await desk.getByLabel('Phone (optional)').fill('2045550134');
    await book('Robin', 'last');

    // She calls back: could it be now? Read inside the retry, since a new
    // quarter hour can start between choosing the time and saving it.
    const visit = (name: string) =>
      page.locator('[data-visit]').filter({ hasText: name });
    const panel = page.locator('[data-visit-panel]');
    const sooner = page.getByRole('form', { name: 'Move this visit' });
    await expect(visit('Petra Phone')).toBeVisible();
    await expect(visit('Olive Online')).toBeVisible();
    await expect(async () => {
      if (!(await panel.isVisible())) await visit('Petra Phone').click();
      if (!(await sooner.isVisible())) {
        await panel
          .getByRole('button', { name: 'Move' })
          .click({ timeout: 5_000 });
      }
      const { hour, minute } = now();
      await sooner
        .getByLabel('Time')
        .selectOption(
          `${String(hour).padStart(2, '0')}:${String(minute - (minute % 15)).padStart(2, '0')}`
        );
      await sooner.getByRole('button', { name: 'Move visit' }).click();
      await expect(page.getByText(/Petra Phone moved to/)).toBeVisible({
        timeout: 10_000,
      });
    }).toPass({ timeout: 60_000 });

    // ---- Someone walks in, and Avery is free.
    await goTo(page, 'Overview', 'Today');
    const row = (name: string) =>
      page.locator('[data-next-visit]').filter({ hasText: name });
    await open(page, 'New appointment', desk);
    await desk.getByRole('button', { name: 'Someone new' }).click();
    await desk.getByLabel('First name').fill('Wanda');
    await book('Avery', 'first');
    await expect(row('Wanda')).toBeVisible({ timeout: 30_000 });

    // Seen, done, and paid: $20 in cash, the rest and a tip on the card.
    await row('Wanda')
      .getByRole('button', { name: /^Check in/ })
      .click();
    await row('Wanda').getByRole('button', { name: /^Done/ }).click();
    const payment = page.locator('[data-payment-sheet]');
    await row('Wanda')
      .getByRole('button', { name: /^Take payment/ })
      .click();
    await expect(payment.locator('[data-total]')).toContainText(TOTAL, {
      timeout: 60_000,
    });
    await payment.getByLabel('Tip', { exact: true }).fill(TIP);
    await payment.getByRole('button', { name: 'Split the payment' }).click();
    await payment.getByLabel('Payment 1 amount').fill(IN_CASH);
    await payment.getByLabel('Payment 1 method').selectOption('CASH');
    await payment.getByText('Card', { exact: true }).last().click();
    await expect(payment.locator('[data-collect]')).toContainText(IN_CASH);
    await payment
      .getByRole('button', { name: new RegExp(`^Record .*${DAY_TOTAL}$`) })
      .click();
    await expect(payment).toBeHidden({ timeout: 30_000 });
    await expect(row('Wanda').getByText('Paid')).toBeVisible();

    // Petra never came.
    await row('Petra Phone')
      .getByRole('button', { name: /^No-show/ })
      .click();
    await expect(
      row('Petra Phone').getByRole('button', { name: /^Undo/ })
    ).toBeVisible();
    await expect(row('Olive Online')).toBeVisible();

    // ---- Closing: what came in, and the drawer.
    await goTo(page, 'Sales');
    const method = (name: string) =>
      page.locator('[data-by-method]').getByRole('row', {
        name: new RegExp(`^${name}`),
      });
    await expect(page.locator('[data-day-total]')).toContainText(DAY_TOTAL);
    await expect(method('Cash')).toContainText(IN_CASH);
    await expect(method('Card')).toContainText(BY_CARD);
    await expect(method('Card')).toContainText(TIP);
    await expect(page.locator('[data-made-of]')).toContainText('GST 5%');
    await expect(page.locator('[data-tips]')).toContainText('Avery');
    await expect(
      page.locator('[data-loose-ends]'),
      'nothing is left unpaid or unfinished'
    ).toHaveCount(0);

    const till = page.locator('[data-till]');
    await expect(async () => {
      await till.getByLabel('Float it started with').fill('');
      await till.getByLabel('Float it started with').fill('100');
      await expect(till.locator('[data-expected]')).toContainText('120.00', {
        timeout: 2_000,
      });
    }).toPass({ timeout: 30_000 });
    await till.getByLabel('Counted').fill('120');
    await expect(till.locator('[data-difference]')).toHaveText('Exact');
    await till.getByRole('button', { name: 'Close the day' }).click();
    await expect(till.locator('[data-closes] li').first()).toContainText(
      'Exact',
      { timeout: 30_000 }
    );
    await expect(page.locator('[data-sales-day]')).toContainText('Closed');
  } finally {
    // The salon takes everything it made with it.
    await prisma.business.deleteMany({ where: { name: salonName } });
    await prisma.user.deleteMany({ where: { email } });
  }
});
