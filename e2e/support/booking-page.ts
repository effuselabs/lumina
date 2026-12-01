import { type Page, expect } from '@playwright/test';

/**
 * Driving the public booking page, `/book/[businessId]`.
 *
 * Shared by `booking-loop.spec.ts`, which books the seeded salon, and
 * `sign-up-loop.spec.ts`, which books one it has just created. The reasons
 * behind each wait are written up beside the original steps in
 * booking-loop.spec.ts; the short version is that every step is a lazily
 * compiled chunk on a cold dev server.
 */

/** A step is a lazily-loaded chunk the dev server compiles on first use. */
export const STEP_TRANSITION_TIMEOUT = 20_000;

export interface BookingClient {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

/**
 * Click a specific date in the booking calendar, advancing the month first
 * if the target falls outside the one on screen.
 *
 * Day cells are buttons labelled with the day number alone, so the match is
 * exact — otherwise "1" also matches "13" and "21".
 */
export async function selectOpenDate(
  page: Page,
  isoDate: string
): Promise<void> {
  const target = new Date(`${isoDate}T00:00:00Z`);
  const targetMonth = target.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // Matched on its text rather than its level. `CardTitle` renders an <h3>,
  // so "Select Date" and "Available Times" are level-3 headings too, and
  // `{ level: 3 }` picks whichever comes first — not the month.
  const monthHeading = page.getByRole('heading', {
    name: /^[A-Z][a-z]+ \d{4}$/,
  });

  /*
   * Advance until the month matches, rather than clicking once.
   *
   * A single click was enough while every project booked the same day about
   * a week out. Now each project takes its own open day, so the target can
   * be three weeks out and land two months ahead when the run starts near
   * the end of a month. Three clicks is more than that ever needs; the bound
   * is there so a mislabelled control fails the test rather than hanging it.
   */
  for (let hop = 0; hop < 3; hop += 1) {
    if ((await monthHeading.textContent())?.trim() === targetMonth) break;
    await page.getByRole('button', { name: /^next month$/i }).click();
  }
  await expect(monthHeading).toHaveText(targetMonth);

  // Day cells are buttons labelled with the number alone, so the match is
  // exact — otherwise "1" also matches "13" and "21".
  await page
    .getByRole('button', { name: String(target.getUTCDate()), exact: true })
    .click();
}

/**
 * Book the first offered time for one service on one day, as a client would,
 * and wait for the confirmation.
 */
export async function bookFirstSlot(
  page: Page,
  booking: {
    businessId: string;
    serviceName: string;
    isoDate: string;
    client: BookingClient;
  }
): Promise<void> {
  await page.goto(`/book/${booking.businessId}`);
  await expect(
    page.getByRole('heading', { name: /select your services/i })
  ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });

  // Selecting toggles, so only click while Continue is still disabled: a
  // click before hydration is lost, and a second one would deselect.
  const serviceButton = page.getByRole('button', {
    name: `Add Service: ${booking.serviceName}`,
    exact: true,
  });
  const continueButton = page.getByRole('button', { name: /^continue/i });
  await expect(async () => {
    if (await continueButton.isDisabled()) await serviceButton.click();
    await expect(continueButton).toBeEnabled({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await continueButton.click();

  await expect(page.getByText(/date & time|choose a time/i)).toBeVisible({
    timeout: STEP_TRANSITION_TIMEOUT,
  });
  await selectOpenDate(page, booking.isoDate);
  const firstSlot = page
    .getByRole('button', { name: /\d{1,2}:\d{2}\s*(am|pm)/i })
    .first();
  await expect(
    firstSlot,
    'at least one bookable time slot is offered'
  ).toBeVisible({ timeout: 15_000 });
  await firstSlot.click();
  await page.getByRole('button', { name: /^continue/i }).click();

  await expect(page.getByText(/your information/i)).toBeVisible({
    timeout: STEP_TRANSITION_TIMEOUT,
  });
  const { client } = booking;
  await page
    .getByRole('textbox', { name: /first name/i })
    .fill(client.firstName);
  await page.getByRole('textbox', { name: /last name/i }).fill(client.lastName);
  await page.getByRole('textbox', { name: /email/i }).fill(client.email);
  await page.getByRole('textbox', { name: /phone/i }).fill(client.phone);
  await page.getByRole('button', { name: /continue to confirmation/i }).click();

  await expect(page.getByText(/review your booking/i)).toBeVisible({
    timeout: STEP_TRANSITION_TIMEOUT,
  });
  await page.getByRole('button', { name: /confirm booking/i }).click();
  await expect(
    page.getByRole('heading', { name: /booking confirmed/i }),
    'the client is shown a confirmation'
  ).toBeVisible({ timeout: 30_000 });
}
