import { PrismaClient } from '@prisma/client';
import { type Page } from '@playwright/test';
import { expectNoViolations } from './support/axe';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * Breaks, days off and closed dates (#270): each lists who is booked in it
 * before it is saved, shows on the calendar, and is no longer offered to
 * clients. Weeks ahead, on days no other spec books. Who may enter what is
 * pinned in __tests__/lib/services/time-away.test.ts.
 */

const prisma = new PrismaClient();
const visits: string[] = [];
const notes: string[] = [];
const closed: Date[] = [];
test.afterAll(async () => {
  await prisma.appointment.deleteMany({ where: { id: { in: visits } } });
  await prisma.timeAway.deleteMany({ where: { note: { in: notes } } });
  await prisma.businessHoliday.deleteMany({
    where: { date: { in: closed }, name: 'Stocktaking' },
  });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

/** Someone booked an hour or so into `date`, and what the salon offers then. */
async function bookOn(page: Page, date: string, lastName: string) {
  const business = await seededBusiness();
  const link = await prisma.staffService.findFirstOrThrow({
    where: {
      staff: {
        businessId: business.id,
        isActive: true,
        acceptsOnlineBookings: true,
        ...rosteredOn(date),
      },
      service: { isActive: true, isOnline: true, duration: { lte: 60 } },
    },
    orderBy: [{ staffId: 'asc' }, { serviceId: 'asc' }],
    select: {
      staffId: true,
      serviceId: true,
      staff: { select: { displayName: true } },
    },
  });
  const offered = async (): Promise<string[]> => {
    const answer = await page.request.get(
      `/api/public/booking/${business.id}/availability?${new URLSearchParams({
        serviceIds: link.serviceId,
        staffId: link.staffId,
        date,
      })}`
    );
    expect(answer.ok(), await answer.text()).toBe(true);
    const { availableSlots } = await answer.json();
    return availableSlots.map((slot: { startTime: string }) => slot.startTime);
  };
  const before = await offered();
  expect(before.length).toBeGreaterThan(8);
  const startTime = before[4];
  const booked = await page.request.post(
    `/api/businesses/${business.id}/desk`,
    {
      data: {
        serviceIds: [link.serviceId],
        staffId: link.staffId,
        startTime,
        client: {
          firstName: 'Away',
          lastName,
          phone: `204${String(Date.now()).slice(-7)}`,
        },
      },
    }
  );
  expect(booked.ok(), await booked.text()).toBe(true);
  const { startTime: at, id } = await prisma.appointment.findFirstOrThrow({
    where: {
      businessId: business.id,
      staffId: link.staffId,
      startTime: new Date(startTime),
      status: { not: 'CANCELLED' },
    },
    select: { id: true, startTime: true },
  });
  visits.push(id);
  /** On the salon's clock, as a time field takes it. */
  const clock = (instant: Date) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: business.timezone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(instant);
  return { business, link, offered, at, id, clock };
}

test('a break lists who is booked in it, then shows on the calendar and is no longer offered', async ({
  page,
}) => {
  await signInAsOwner(page);
  const date = await nextOpenDate(
    (await seededBusiness()).id,
    32 + projectIndex()
  );
  const { business, link, offered, at, id, clock } = await bookOn(
    page,
    date,
    'Break'
  );
  const until = new Date(at.getTime() + 2 * 3_600_000);

  await page.goto(
    `/dashboard/${business.slug}/appointments/calendar?date=${date}`
  );
  const sheet = page.locator('[data-away-sheet]');
  await expect(async () => {
    await page.getByRole('button', { name: 'Block time' }).click();
    await expect(sheet).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await sheet.getByLabel('For', { exact: true }).selectOption(link.staffId);
  await sheet.getByLabel('From').fill(clock(at));
  await sheet.getByLabel('Until').fill(clock(until));
  const note = `Break ${Date.now()}`;
  notes.push(note);
  await sheet.getByLabel(/^Note/).fill(note);
  await sheet.getByRole('button', { name: 'Save' }).click();

  // Said first, not saved yet.
  await expect(sheet.locator('[data-booked-then]')).toContainText('Away Break');
  expect(await prisma.timeAway.count({ where: { note } })).toBe(0);
  await expectNoViolations(page, '[data-away-sheet]');
  await sheet
    .getByRole('button', { name: 'Save, and keep them booked' })
    .click();
  await expect(sheet).toBeHidden();

  const column = page.locator(`[data-column="${link.staffId}"]`);
  const block = column.locator('[data-away]', { hasText: note });
  await expect(block).toBeVisible();
  await expect(column.locator(`[data-visit="${id}"]`)).toBeVisible();
  await expectNoViolations(page, '[data-calendar-grid]');
  const times = await offered();
  expect(times.length).toBeGreaterThan(0);
  expect(
    times.filter(time => new Date(time) >= at && new Date(time) < until)
  ).toEqual([]);

  // Tapped, it opens to change; removed, the time is offered again.
  await block.click({ position: { x: 4, y: 100 } });
  await expect(sheet.getByLabel(/^Note/)).toHaveValue(note);
  await sheet.getByRole('button', { name: 'Remove' }).click();
  await expect(block).toHaveCount(0);
  expect((await offered()).length).toBeGreaterThan(times.length);
});

test('a closed date lists who is booked, and closes the calendar and the booking page', async ({
  page,
}) => {
  await signInAsOwner(page);
  const date = await nextOpenDate(
    (await seededBusiness()).id,
    37 + projectIndex()
  );
  const { business, offered } = await bookOn(page, date, 'Closed');
  closed.push(new Date(`${date}T00:00:00Z`));

  await page.goto(`/dashboard/${business.slug}/settings`);
  const sheet = page.locator('[data-closed-sheet]');
  await expect(async () => {
    await page.getByRole('button', { name: 'Add a date' }).click();
    await expect(sheet).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  await sheet.getByLabel('First day').fill(date);
  await expect(sheet.getByLabel('Last day')).toHaveValue(date);
  await sheet.getByLabel(/^What for/).fill('Stocktaking');
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(sheet.locator('[data-booked-then]')).toContainText(
    'Away Closed'
  );
  await expectNoViolations(page, '[data-closed-sheet]');
  await sheet
    .getByRole('button', { name: 'Save, and keep them booked' })
    .click();
  await expect(sheet).toBeHidden();
  const row = page.locator('[data-closed-dates] li', {
    hasText: 'Stocktaking',
  });
  await expect(row).toContainText('Closed');
  expect(await offered()).toEqual([]);

  await page.goto(
    `/dashboard/${business.slug}/appointments/calendar?date=${date}`
  );
  await expect(page.getByText('Closed for Stocktaking')).toBeVisible();

  await page.goto(`/dashboard/${business.slug}/settings`);
  await expect(async () => {
    await row.getByRole('button', { name: /^Remove/ }).click();
    await expect(row).toHaveCount(0, { timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  expect((await offered()).length).toBeGreaterThan(0);
});
