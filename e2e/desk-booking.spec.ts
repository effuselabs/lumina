import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { DateTime } from 'luxon';
import { signInAsOwner } from './support/sign-in';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';

/**
 * Stage 5b's definition of done (#159): a staff member books a phone-in
 * client in one sheet, without leaving the calendar, and the booking is
 * written through the same engine and staff lock as `/book`
 * (desk-booking-api.spec.ts covers the rules and the lock directly).
 */

const prisma = new PrismaClient();
test.afterAll(() => prisma.$disconnect());

/** "Thursday, December 17": how the sheet's day strip names a day. */
function dayName(date: string): string {
  return DateTime.fromISO(date, { zone: 'utc' }).toFormat('cccc, LLLL d');
}

/** A short service, and a stylist who does it and works on `date`. */
async function visit(businessId: string, date: string) {
  return prisma.staffService.findFirstOrThrow({
    where: {
      staff: { businessId, isActive: true, ...rosteredOn(date) },
      service: { businessId, isActive: true, duration: { lte: 45 } },
    },
    orderBy: [{ staff: { displayName: 'asc' } }, { service: { name: 'asc' } }],
    select: {
      staff: { select: { id: true, displayName: true } },
      service: { select: { id: true, name: true } },
    },
  });
}

async function openCalendar(page: Page, slug: string) {
  await page.goto(`/dashboard/${slug}/appointments/calendar`);
  // Hydrated and scrolled to where it opens (components/calendar/day-grid.tsx).
  await expect(page.locator('[data-calendar-grid]')).toHaveAttribute(
    'data-opened',
    /^\d{4}-\d{2}-\d{2}$/,
    { timeout: 60_000 }
  );
}

const sheet = (page: Page) =>
  page.getByRole('dialog', { name: 'New appointment' });

/**
 * Open the sheet with `open`, again until it shows: a click before the page
 * has hydrated does nothing, and the dev server compiles the sheet on first
 * use.
 */
async function openSheet(page: Page, open: () => Promise<void>) {
  await expect(async () => {
    if (!(await sheet(page).isVisible())) await open();
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 });
  }).toPass({ timeout: 60_000 });
}

test.describe.configure({ timeout: 120_000 });

test.describe('booking at the desk', () => {
  test('books a phone-in client from the calendar, in one sheet', async ({
    page,
  }) => {
    const business = await seededBusiness();
    const date = await nextOpenDate(business.id, 4 + projectIndex());
    const { staff, service } = await visit(business.id, date);
    const stamp = Date.now();
    const firstName = 'Caller';
    const lastName = `Number${stamp}`;
    const phone = `204${String(stamp).slice(-7)}`;

    await signInAsOwner(page);
    await openCalendar(page, business.slug);
    const calendarUrl = page.url();

    await openSheet(page, () =>
      page.getByRole('button', { name: 'New appointment' }).first().click()
    );
    const desk = sheet(page);

    // The call starts with who it is: the search has focus.
    const search = desk.getByLabel('Find a client by name or phone');
    await expect(search).toBeFocused();
    await search.fill(`${firstName} ${lastName}`);
    await desk
      .getByRole('button', { name: `New client: ${firstName} ${lastName}` })
      .click();
    await expect(desk.getByLabel('First name')).toHaveValue(firstName);
    await expect(desk.getByLabel('Last name')).toHaveValue(lastName);
    await desk.getByLabel('Phone (optional)').fill(phone);

    await desk.getByText(service.name, { exact: true }).click();
    await desk.getByText(staff.displayName, { exact: true }).click();
    await desk
      .getByRole('button', { name: dayName(date), exact: true })
      .click();

    const firstTime = desk
      .getByRole('group', { name: /^(Morning|Afternoon|Evening)$/ })
      .first()
      .getByRole('button')
      .first();
    await firstTime.click();
    await expect(firstTime).toHaveAttribute('aria-pressed', 'true');

    // The booking, read back as it will be said down the phone.
    const readBack = desk.locator('[data-read-back]');
    await expect(readBack).toContainText(
      `${firstName} ${lastName} for ${service.name} with ${staff.displayName} on`
    );

    await desk.getByRole('button', { name: 'Book appointment' }).click();

    await expect(
      page.getByText(
        `Booked ${firstName} ${lastName} with ${staff.displayName}`
      )
    ).toBeVisible();
    await expect(desk).toBeHidden();
    // Still on the calendar.
    expect(page.url()).toBe(calendarUrl);

    const booked = await prisma.appointment.findFirstOrThrow({
      where: {
        businessId: business.id,
        clientName: `${firstName} ${lastName}`,
      },
      select: {
        staffId: true,
        status: true,
        startTime: true,
        client: { select: { phone: true } },
        services: { select: { serviceId: true } },
      },
    });
    expect(booked.staffId).toBe(staff.id);
    expect(booked.status).toBe('SCHEDULED');
    expect(booked.services.map(s => s.serviceId)).toEqual([service.id]);
    expect(booked.client?.phone).toContain(phone.slice(-4));
    expect(
      DateTime.fromJSDate(booked.startTime)
        .setZone(business.timezone)
        .toISODate()
    ).toBe(date);
  });

  test('books a walk-in by first name alone, and rebooks them (#272)', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'The same sheet; one size is enough for the record.');
    const business = await seededBusiness();
    const date = await nextOpenDate(business.id, 6 + projectIndex());
    const { staff, service } = await visit(business.id, date);
    const name = `Walkin${Date.now()}`;
    const booked = () =>
      prisma.appointment.findMany({
        where: { businessId: business.id, clientName: name },
        select: { clientId: true, clientPhone: true },
      });

    await signInAsOwner(page);
    await page.goto(
      `/dashboard/${business.slug}/appointments/calendar?date=${date}`
    );
    await openSheet(page, () =>
      page.getByRole('button', { name: 'New appointment' }).first().click()
    );
    const desk = sheet(page);
    await desk.getByRole('button', { name: 'Someone new' }).click();
    await desk.getByLabel('First name').fill(name);
    await expect(desk.getByText('A name is enough.')).toBeVisible();
    const pickTime = async () => {
      await desk
        .getByRole('button', { name: dayName(date), exact: true })
        .click();
      await desk
        .getByRole('group', { name: /^(Morning|Afternoon|Evening)$/ })
        .first()
        .getByRole('button')
        .first()
        .click();
    };
    await desk.getByText(service.name, { exact: true }).click();
    await desk.getByText(staff.displayName, { exact: true }).click();
    await pickTime();
    await desk.getByRole('button', { name: 'Book appointment' }).click();
    await expect(desk).toBeHidden();
    expect(await booked()).toEqual([{ clientId: null, clientPhone: null }]);
    expect(
      await prisma.client.count({
        where: { businessId: business.id, firstName: name },
      })
    ).toBe(0);

    // On the calendar under that name, and booked again without typing it.
    await page
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    const panel = page.locator('[data-visit-panel]');
    await panel.getByRole('button', { name: 'Rebook' }).click();
    await expect(desk.locator('[data-read-back]')).toContainText(name);
    await pickTime();
    await desk.getByRole('button', { name: 'Book appointment' }).click();
    await expect(desk).toBeHidden();
    expect(await booked()).toHaveLength(2);
  });

  test('finds an existing client, and opens from ⌘K and from Today', async ({
    page,
  }) => {
    const business = await seededBusiness();
    const client = await prisma.client.findFirstOrThrow({
      where: { businessId: business.id },
      orderBy: { lastName: 'asc' },
      select: { firstName: true, lastName: true },
    });

    await signInAsOwner(page);

    // From Today.
    await page.goto(`/dashboard/${business.slug}`);
    await openSheet(page, () =>
      page.getByRole('button', { name: 'New appointment' }).click()
    );
    await page.keyboard.press('Escape');
    await expect(sheet(page)).toBeHidden();

    // From the keyboard, anywhere in the dashboard.
    await openCalendar(page, business.slug);
    const palette = page.getByRole('dialog', { name: 'Search Lumina' });
    await expect(async () => {
      if (!(await palette.isVisible())) await page.keyboard.press('Control+k');
      await expect(palette).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    await page.keyboard.type('new app');
    await page.keyboard.press('Enter');
    await expect(sheet(page)).toBeVisible({ timeout: 30_000 });

    const desk = sheet(page);
    await desk
      .getByLabel('Find a client by name or phone')
      .fill(`${client.firstName.slice(0, 3)} ${client.lastName.slice(0, 3)}`);
    await desk
      .getByRole('list', { name: 'Clients found' })
      .getByRole('button', {
        name: new RegExp(`^${client.firstName} ${client.lastName}`),
      })
      .first()
      .click();
    await expect(desk.locator('[data-read-back]')).toContainText(
      `${client.firstName} ${client.lastName} for a service`
    );
  });
});
