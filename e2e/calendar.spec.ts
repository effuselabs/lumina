import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { signInAsOwner } from './support/sign-in';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';

/**
 * Stage 5c's definition of done (#160): from the calendar, a client is
 * checked in and a visit is moved, by dragging and from its panel, through
 * the stylist's lock; a cancel takes it off the day and Undo puts it back.
 * The rules themselves are pinned in desk-calendar-api.spec.ts.
 */

const prisma = new PrismaClient();
// What these tests booked goes, or repeated local runs fill the day.
/** Only this worker's bookings: another may still be looking at its own. */
const made: string[] = [];
test.afterAll(async () => {
  await prisma.appointment.deleteMany({
    where: { id: { in: made } },
  });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

/** A stylist rostered on `date`, a short service they do, and its times. */
async function setUp(page: Page, date: string, businessId: string) {
  const link = await prisma.staffService.findFirstOrThrow({
    where: {
      staff: {
        businessId,
        isActive: true,
        ...rosteredOn(date),
      },
      service: { isActive: true, duration: { lte: 60 } },
    },
    orderBy: [{ staffId: 'desc' }, { serviceId: 'asc' }],
    select: { staffId: true, serviceId: true },
  });
  const slots: { startTime: string }[] = (
    await (
      await page.request.get(
        `/api/businesses/${businessId}/desk/availability?${new URLSearchParams({
          serviceIds: link.serviceId,
          staffId: link.staffId,
          date,
        })}`
      )
    ).json()
  ).slots;
  expect(slots.length).toBeGreaterThan(8);
  return { ...link, slots };
}

async function book(
  page: Page,
  businessId: string,
  link: { staffId: string; serviceId: string },
  startTime: string,
  lastName: string
) {
  const stamp = Date.now();
  const response = await page.request.post(
    `/api/businesses/${businessId}/desk`,
    {
      data: {
        serviceIds: [link.serviceId],
        staffId: link.staffId,
        startTime,
        client: {
          firstName: 'Calendar',
          lastName,
          phone: `204${String(stamp).slice(-7)}`,
        },
      },
    }
  );
  expect(response.status(), await response.text()).toBe(201);
  const { id } = (await response.json()).appointment as { id: string };
  made.push(id);
  return id;
}

const block = (page: Page, name: string) =>
  page.locator('[data-visit]').filter({ hasText: name });

const panel = (page: Page) => page.locator('[data-visit-panel]');

/**
 * The grid, hydrated and scrolled to where it opens. It arrives from the
 * server at the top of the day and scrolls once it hydrates, so a visit
 * measured before that moves under the mouse: the drag below found its
 * visit half an hour "off" when the day's first visit was late enough to
 * scroll for.
 */
async function openCalendar(page: Page, slug: string, date: string) {
  await page.goto(`/dashboard/${slug}/appointments/calendar?date=${date}`);
  await expect(page.locator('[data-calendar-grid]')).toHaveAttribute(
    'data-opened',
    date,
    { timeout: 60_000 }
  );
}

/** Open a visit's panel; again until it opens, as before hydration it can't. */
async function openVisit(page: Page, name: string) {
  await expect(async () => {
    if (!(await panel(page).isVisible())) await block(page, name).click();
    await expect(panel(page)).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
}

test('checks a client in, moves them from the panel, and cancels with Undo', async ({
  page,
}) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  const date = await nextOpenDate(business.id, 14 + projectIndex());
  const link = await setUp(page, date, business.id);
  const name = `Panel ${Date.now()}`;
  const id = await book(page, business.id, link, link.slots[0].startTime, name);

  await openCalendar(page, business.slug, date);
  await openVisit(page, `Calendar ${name}`);

  // Check in: the panel and the block both say so, and so does the record.
  await panel(page).getByRole('button', { name: 'Check in' }).click();
  await expect(panel(page).getByText(/^Arrived /)).toBeVisible();
  await expect(block(page, `Calendar ${name}`)).toHaveAttribute(
    'data-arrived',
    'true'
  );
  await expect
    .poll(
      async () =>
        (
          await prisma.appointment.findUniqueOrThrow({
            where: { id },
            select: { checkedInAt: true },
          })
        ).checkedInAt
    )
    .not.toBeNull();

  // Move from the panel, to the middle of the day.
  const target = link.slots[Math.floor(link.slots.length / 2)].startTime;
  const targetLabel = await page.evaluate(
    ([at, zone]) =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(new Date(at)),
    [target, business.timezone]
  );
  await panel(page).getByRole('button', { name: 'Move' }).click();
  const form = page.getByRole('form', { name: 'Move this visit' });
  await form.getByLabel('Time').selectOption(targetLabel);
  await form.getByRole('button', { name: 'Move visit' }).click();
  await expect(page.getByText(/moved to/)).toBeVisible();
  await expect
    .poll(async () =>
      (
        await prisma.appointment.findUniqueOrThrow({
          where: { id },
          select: { startTime: true },
        })
      ).startTime.toISOString()
    )
    .toBe(target);

  // Cancel: gone from the day at once. Undo: back, and booked again.
  await openVisit(page, `Calendar ${name}`);
  await panel(page).getByRole('button', { name: 'Cancel visit' }).click();
  await expect(block(page, `Calendar ${name}`)).toHaveCount(0);
  // The cancel's own toast: the move's may still be showing above it.
  await page
    .locator('[data-sonner-toast]')
    .filter({ hasText: 'cancelled' })
    .getByRole('button', { name: 'Undo' })
    .click();
  await expect(block(page, `Calendar ${name}`)).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await prisma.appointment.findUniqueOrThrow({
            where: { id },
            select: { status: true },
          })
        ).status
    )
    .toBe('SCHEDULED');
});

test('drags a visit to a later time, and the lock refuses a drop onto another', async ({
  page,
  isMobile,
}) => {
  test.skip(
    isMobile,
    'Dragging with a finger is a long press; the panel covers phones.'
  );
  const business = await seededBusiness();
  await signInAsOwner(page);
  const date = await nextOpenDate(business.id, 16 + projectIndex());
  const link = await setUp(page, date, business.id);
  const stamp = Date.now();
  // Times picked by value, not by index: earlier visits leave gaps in the
  // list, so slots[8] is not always two hours on. The visit starts where an
  // hour later is free too (the drop), and the other sits three hours on.
  const HOUR = 60 * 60 * 1000;
  const starts = link.slots.map(slot => new Date(slot.startTime).getTime());
  const start = starts.find(
    t => starts.includes(t + HOUR) && starts.some(u => u >= t + 3 * HOUR)
  );
  const heldAt = starts.find(u => start !== undefined && u >= start + 3 * HOUR);
  if (start === undefined || heldAt === undefined) {
    throw new Error(`No clear three hours for this stylist on ${date}`);
  }
  const first = await book(
    page,
    business.id,
    link,
    new Date(start).toISOString(),
    `Drag ${stamp}`
  );
  await book(
    page,
    business.id,
    link,
    new Date(heldAt).toISOString(),
    `Held ${stamp}`
  );

  await openCalendar(page, business.slug, date);
  const dragged = block(page, `Calendar Drag ${stamp}`);
  const held = block(page, `Calendar Held ${stamp}`);
  await expect(dragged).toBeVisible();

  // Onto the other visit: the screen moves it, the lock refuses, and it
  // goes back with the reason.
  const from = (await dragged.boundingBox())!;
  const onto = (await held.boundingBox())!;
  await page.mouse.move(from.x + 10, from.y + 4);
  await page.mouse.down();
  await page.mouse.move(from.x + 12, from.y + 12, { steps: 3 });
  await page.mouse.move(from.x + 10, onto.y + 4, { steps: 8 });
  await expect(page.locator('[data-drop-ghost]')).toBeVisible();
  await page.mouse.up();
  await expect(page.getByText(/already has someone then/)).toBeVisible();
  await expect
    .poll(async () => (await dragged.boundingBox())!.y)
    .toBeCloseTo(from.y, 0);

  // An hour down, clear of both: it lands, and Undo is offered.
  await page.mouse.move(from.x + 10, from.y + 4);
  await page.mouse.down();
  await page.mouse.move(from.x + 12, from.y + 12, { steps: 3 });
  await page.mouse.move(from.x + 10, from.y + 4 + 64, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByText(/moved to/)).toBeVisible();
  const expected = new Date(start + HOUR).toISOString();
  await expect
    .poll(async () =>
      (
        await prisma.appointment.findUniqueOrThrow({
          where: { id: first },
          select: { startTime: true },
        })
      ).startTime.toISOString()
    )
    .toBe(expected);
});

test('passes axe in both themes', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate(
      picked => window.localStorage.setItem('lumina-theme', picked),
      theme
    );
    await openCalendar(page, business.slug, await nextOpenDate(business.id));
    const { violations } = await new AxeBuilder({ page })
      .include('[data-calendar-grid]')
      .include('h1')
      .analyze();
    expect(
      violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`),
      theme
    ).toEqual([]);
  }
});
