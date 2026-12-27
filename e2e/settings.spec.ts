import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import { waitForEmail } from './support/outbox';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';
import { DEMO_EMMA_EMAIL, DEMO_PASSWORD } from '../prisma/demo-accounts';
import { signInAsOwner } from './support/sign-in';

/**
 * Settings (#162): an owner changes the salon's hours, colour and logo and
 * sees the booking page follow; the takings switch reaches stylists; and
 * stylists can't open the page at all. Every test puts the salon back as
 * the seed left it, since the rest of the suite books against it.
 */

const prisma = new PrismaClient();
test.afterAll(() => prisma.$disconnect());

async function openSettings(page: Page, slug: string) {
  await page.goto(`/dashboard/${slug}/settings`);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Settings' })
  ).toBeVisible({ timeout: 60_000 });
}

/** The status line beside a section's heading. */
const status = (page: Page, section: string) =>
  page.getByRole('region', { name: section }).getByRole('status').first();

/** The first save of a run waits for the dev server to compile its route. */
const saved = (page: Page, section: string) =>
  expect(status(page, section)).toHaveText('Saved', { timeout: 30_000 });

test('opening a day in Settings opens it on the booking page', async ({
  page,
}) => {
  const business = await seededBusiness();
  const sunday = await prisma.businessHours.findUniqueOrThrow({
    where: { businessId_dayOfWeek: { businessId: business.id, dayOfWeek: 0 } },
  });
  expect(sunday.isClosed, 'the demo salon is closed on Sundays').toBe(true);

  try {
    await signInAsOwner(page);
    await openSettings(page, business.slug);
    const hours = page.getByRole('region', { name: 'Opening hours' });

    await hours.getByRole('switch', { name: 'Open on Sunday' }).click();
    await hours.getByLabel('Sunday opens').fill('10:00');
    await hours.getByLabel('Sunday closes').fill('14:00');
    // No seeded stylist works Sundays: the page says what that means.
    await expect(hours.locator('[data-unstaffed]')).toContainText('Sundays');
    await hours.getByRole('button', { name: 'Save hours' }).click();
    await saved(page, 'Opening hours');

    await page.goto(`/book/${business.id}`);
    await expect(
      page
        .getByRole('complementary', { name: `About ${business.name}` })
        .locator('div', { hasText: /^Sunday/ })
        .first()
    ).toContainText('10 AM – 2 PM');
  } finally {
    await prisma.businessHours.update({
      where: { id: sunday.id },
      data: {
        isClosed: sunday.isClosed,
        openTime: sunday.openTime,
        closeTime: sunday.closeTime,
      },
    });
  }
});

test('a colour chosen in Settings is tried on, then painted on /book', async ({
  page,
}) => {
  const business = await seededBusiness();
  const { brandPreset } = await prisma.publicBookingConfig.findUniqueOrThrow({
    where: { businessId: business.id },
    select: { brandPreset: true },
  });

  try {
    await signInAsOwner(page);
    await openSettings(page, business.slug);
    await page.getByRole('radio', { name: 'Lagoon' }).click();
    await expect(page.getByRole('radio', { name: 'Lagoon' })).toBeChecked();
    await expect(page.locator('[data-try-on] figcaption')).toContainText(
      'Lagoon'
    );
    await saved(page, 'Your booking page');

    await page.goto(`/book/${business.id}`);
    await expect(page.locator('[data-salon-band]')).toHaveAttribute(
      'data-salon-band',
      'lagoon'
    );
  } finally {
    await prisma.publicBookingConfig.update({
      where: { businessId: business.id },
      data: { brandPreset },
    });
  }
});

test('an uploaded logo is redrawn, served, and given the plate it needs', async ({
  page,
}) => {
  const business = await seededBusiness();
  const { logo } = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
    select: { logo: true },
  });
  // Near-black marks on a see-through ground: lost on a dark plate.
  const mark = await sharp({
    create: {
      width: 120,
      height: 120,
      channels: 4,
      background: { r: 17, g: 17, b: 17, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  const png = await sharp({
    create: {
      width: 240,
      height: 240,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: mark, gravity: 'centre' }])
    .png()
    .toBuffer();

  try {
    await signInAsOwner(page);
    await openSettings(page, business.slug);
    await page
      .getByRole('region', { name: 'Your booking page' })
      .locator('input[type=file]')
      .setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
    await saved(page, 'Your booking page');
    await expect(
      page.getByText('Its dark marks sit on a light plate')
    ).toBeVisible();

    const src = await page
      .locator('[data-try-on] [data-phone="dark"] img')
      .getAttribute('src');
    expect(src).toMatch(new RegExp(`^/book/${business.id}/logo\\?v=`));
    const served = await page.request.get(src ?? '');
    expect(served.headers()['content-type']).toBe('image/png');

    // On a client's phone set to dark, the plate stays light.
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(`/book/${business.id}`);
    const plate = page.locator('header img').locator('..');
    await expect(plate).toHaveCSS('background-color', 'rgb(240, 244, 246)');
  } finally {
    await prisma.businessLogo.deleteMany({
      where: { businessId: business.id },
    });
    await prisma.business.update({
      where: { id: business.id },
      data: { logo },
    });
  }
});

test('the owner shares the takings with stylists, and takes them back', async ({
  browser,
  page,
}) => {
  // Two people sign in, each to a page the dev server may compile first.
  test.setTimeout(90_000);
  const business = await seededBusiness();

  try {
    await signInAsOwner(page);
    await openSettings(page, business.slug);
    const takings = page.getByRole('switch', {
      name: 'Show stylists the day’s sales',
    });
    await expect(takings).not.toBeChecked();
    await takings.click();
    await saved(page, 'Stylists');

    const stylist = await browser.newPage();
    await stylist.goto('/auth/signin');
    await stylist.locator('#email').fill(DEMO_EMMA_EMAIL);
    await stylist.locator('#password').fill(DEMO_PASSWORD);
    await stylist.getByRole('button', { name: /^sign in$/i }).click();
    await stylist.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });
    await expect(
      stylist.locator('[data-figures] [data-figure="Sales"]')
    ).toBeVisible({ timeout: 60_000 });

    // Settings is the owner's and the manager's: not in a stylist's menus,
    // and the page sends them back to their own day.
    await stylist.goto(`/dashboard/${business.slug}/settings`);
    await expect(
      stylist.getByRole('heading', { level: 1, name: 'Settings' })
    ).toHaveCount(0);
    await stylist.close();

    await takings.click();
    await expect(takings).not.toBeChecked();
    await saved(page, 'Stylists');
  } finally {
    await prisma.business.update({
      where: { id: business.id },
      data: { showTakingsToStaff: false },
    });
  }
});

test('what clients should know reaches the booking page and the next email', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const business = await seededBusiness();
  const before = await prisma.business.findUniqueOrThrow({
    where: { id: business.id },
    select: {
      cancellationPolicy: true,
      noShowPolicy: true,
      preparationInstructions: true,
    },
  });
  const stamp = `${Date.now()}${projectIndex()}`;
  const words = `Come in by the blue door on the lane ${stamp}.`;
  const email = `blue-door-${stamp}@example.test`;

  try {
    await signInAsOwner(page);
    await openSettings(page, business.slug);
    const section = page.getByRole('region', {
      name: 'What clients should know',
    });
    // Typed again until it takes: before hydration nothing hears it.
    await expect(async () => {
      await section.getByLabel('Before you come in').fill('');
      await section.getByLabel('Before you come in').fill(words);
      await section.getByLabel('Missed appointments').fill('');
      await section.getByLabel('Cancellations').focus();
      await expect(status(page, 'What clients should know')).toHaveText(
        /Saving|Saved/,
        { timeout: 2_000 }
      );
    }).toPass({ timeout: 30_000 });
    await saved(page, 'What clients should know');

    await page.goto(`/book/${business.id}`);
    const about = page.getByRole('complementary', {
      name: `About ${business.name}`,
    });
    await expect(about).toContainText(words);
    await expect(about).not.toContainText('Missed appointments');

    const date = await nextOpenDate(business.id, 36 + projectIndex());
    const link = await prisma.staffService.findFirstOrThrow({
      where: {
        staff: {
          businessId: business.id,
          isActive: true,
          acceptsOnlineBookings: true,
          ...rosteredOn(date),
        },
        service: { isActive: true, isOnline: true },
      },
      select: { staffId: true, serviceId: true },
    });
    const times = await page.request.get(
      `/api/public/booking/${business.id}/availability?${new URLSearchParams({
        serviceIds: link.serviceId,
        staffId: link.staffId,
        date,
      })}`
    );
    const booked = await page.request.post(
      `/api/businesses/${business.id}/desk`,
      {
        data: {
          serviceIds: [link.serviceId],
          staffId: link.staffId,
          startTime: (await times.json()).availableSlots[0].startTime,
          client: {
            firstName: 'Blue',
            lastName: 'Door',
            email,
            phone: `204${stamp.slice(-7)}`,
          },
        },
      }
    );
    expect(booked.ok(), await booked.text()).toBe(true);
    const confirmation = await waitForEmail({
      to: email,
      templateType: 'booking_confirmation',
    });
    expect(confirmation.text).toContain(words);
  } finally {
    await prisma.business.update({ where: { id: business.id }, data: before });
    await prisma.appointment.deleteMany({
      where: { businessId: business.id, clientEmail: email },
    });
  }
});

test('passes axe in both themes', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate(
      picked => window.localStorage.setItem('lumina-theme', picked),
      theme
    );
    await openSettings(page, business.slug);
    const { violations } = await new AxeBuilder({ page })
      .include('h1')
      .include('section')
      .include('[data-try-on]')
      .analyze();
    expect(
      violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`),
      theme
    ).toEqual([]);
  }
});

test('the counter card prints the booking link as a QR code', async ({
  page,
}) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  await openSettings(page, business.slug);
  await page.getByRole('link', { name: 'Print a counter card' }).click();

  const card = page.locator('[data-counter-card]');
  await expect(card).toBeVisible({ timeout: 60_000 });
  await expect(card.getByRole('heading', { level: 1 })).toHaveText(
    business.name
  );
  await expect(
    card.getByRole('img', { name: 'QR code for the booking link' })
  ).toBeVisible();
  await expect(card).toContainText(`/book/${business.id}`);

  // On paper, only the card.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden();
});
