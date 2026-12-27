import { type Page } from '@playwright/test';
import { expect } from './test';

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

/** A string as a regular expression that matches it literally. */
const literally = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Choose one service on the first screen, which moves on to the times.
 *
 * Each row is a button named "<service>, <duration>, <price>". A tap before
 * hydration is lost, so it is retried until the next screen shows; choosing
 * the same service twice is harmless.
 */
export async function chooseService(
  page: Page,
  serviceName: string
): Promise<void> {
  await expect(
    page.getByRole('heading', { name: 'Choose a service' })
  ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
  const service = page.getByRole('button', {
    name: new RegExp(`^${literally(serviceName)}, `),
  });
  const next = page.getByRole('heading', { name: 'Choose a time' });
  await expect(async () => {
    await service.click();
    await expect(next).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
}

/**
 * Pick a day in the strip of days on the time screen. Each is a button named
 * by its full date, "Thursday, December 10", which is unique within the
 * strip's 60 days at most.
 */
export async function selectOpenDate(
  page: Page,
  isoDate: string
): Promise<void> {
  const name = new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
  const day = page
    .getByRole('group', { name: 'Day' })
    .getByRole('button', { name, exact: true });
  await day.click();
  await expect(day).toHaveAttribute('aria-pressed', 'true');
}

/** The first time offered on the day on screen. */
export function firstTime(page: Page) {
  return page.getByRole('button', { name: /^\d{1,2}:\d{2}\s(AM|PM)$/ }).first();
}

/** Fill the details form on the third screen. */
export async function fillDetails(
  page: Page,
  client: BookingClient
): Promise<void> {
  await page.getByLabel('First name').fill(client.firstName);
  await page.getByLabel('Last name').fill(client.lastName);
  await page.getByRole('textbox', { name: 'Email' }).fill(client.email);
  await page.getByLabel('Phone').fill(client.phone);
}

/**
 * Book the first offered time for one service on one day, as a client would,
 * and wait for the ticket.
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
  await chooseService(page, booking.serviceName);
  await selectOpenDate(page, booking.isoDate);
  const time = firstTime(page);
  await expect(time, 'at least one bookable time is offered').toBeVisible({
    timeout: 15_000,
  });
  await time.click();

  await expect(page.getByRole('heading', { name: 'Your details' })).toBeVisible(
    { timeout: STEP_TRANSITION_TIMEOUT }
  );
  await fillDetails(page, booking.client);
  await page.getByRole('button', { name: 'Book appointment' }).click();
  await expect(
    page.getByRole('heading', { name: /booked/i }),
    'the client is shown the ticket'
  ).toBeVisible({ timeout: 30_000 });
}
