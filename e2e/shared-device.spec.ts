import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { DEMO_OWNER_EMAIL, DEMO_PASSWORD } from '../prisma/demo-accounts';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';

/**
 * Stage 5f's definition of done (#163), as far as a browser can prove it: a
 * device signed in as shared sends no takings and no surnames, shows phone
 * numbers only when tapped, leaves out the money pages, draws Solid, covers
 * itself after 2 minutes idle and signs out after 30. The masking rules are
 * pinned in __tests__/lib/device/shared-device.test.ts; the 2019 iPad is
 * checked by hand.
 */

const prisma = new PrismaClient();
/** Only this worker's bookings: another may still be looking at its own. */
const made: string[] = [];
test.afterAll(async () => {
  await prisma.appointment.deleteMany({
    where: { id: { in: made } },
  });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

async function signInShared(page: Page) {
  await page.goto('/auth/signin');
  await page.locator('#email').fill(DEMO_OWNER_EMAIL);
  await page.locator('#password').fill(DEMO_PASSWORD);
  const box = page.getByRole('checkbox', { name: 'This is a shared device' });
  // Before hydration the box doesn't take a click: again until it does.
  await expect(async () => {
    if (!(await box.isChecked())) await box.click();
    await expect(box).toBeChecked({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });
}

async function openToday(page: Page, slug: string) {
  await page.goto(`/dashboard/${slug}`);
  await expect(page.locator('[data-figures]')).toBeVisible({
    timeout: 60_000,
  });
}

test('sends no takings or surnames, and masks a phone number until tapped', async ({
  page,
}) => {
  const business = await seededBusiness();
  await signInShared(page);
  const cookies = await page.context().cookies();
  expect(
    cookies.find(cookie => cookie.name === 'lumina-shared-device')?.value
  ).toBe('1');

  // Today: no takings on the screen, and none in what the server sent.
  await openToday(page, business.slug);
  await expect(
    page.locator('[data-figures] [data-figure="Takings"]')
  ).toHaveCount(0);
  const html = await (
    await page.request.get(`/dashboard/${business.slug}`)
  ).text();
  expect(html).toMatch(/takings\\?"\s*:\s*null/);
  // Solid, not glass, on <html> so sheets and menus follow it too.
  await expect(page.locator('html')).toHaveAttribute('data-surfaces', 'solid');

  // The money pages are gone from the menus, and sent back from the address.
  await expect(page.getByRole('link', { name: 'Analytics' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Payments' })).toHaveCount(0);
  await page.goto(`/dashboard/${business.slug}/analytics`);
  await expect(page).toHaveURL(new RegExp(`/dashboard/${business.slug}$`));

  // A visit booked on a day ahead: the calendar has the surname's initial.
  const date = await nextOpenDate(business.id, 20 + projectIndex());
  const link = await prisma.staffService.findFirstOrThrow({
    where: {
      staff: { businessId: business.id, isActive: true, ...rosteredOn(date) },
      service: { isActive: true, duration: { lte: 60 } },
    },
    select: { staffId: true, serviceId: true },
  });
  const slots: { startTime: string }[] = (
    await (
      await page.request.get(
        `/api/businesses/${business.id}/desk/availability?${new URLSearchParams(
          { serviceIds: link.serviceId, staffId: link.staffId, date }
        )}`
      )
    ).json()
  ).slots;
  const stamp = Date.now();
  const first = `Shared${stamp}`;
  const phone = `204${String(stamp).slice(-7)}`;
  const booked = await page.request.post(
    `/api/businesses/${business.id}/desk`,
    {
      data: {
        serviceIds: [link.serviceId],
        staffId: link.staffId,
        startTime: slots[0].startTime,
        client: { firstName: first, lastName: 'Martinez', phone },
      },
    }
  );
  expect(booked.status(), await booked.text()).toBe(201);
  made.push((await booked.json()).appointment.id);

  await page.goto(
    `/dashboard/${business.slug}/appointments/calendar?date=${date}`
  );
  const block = page.locator('[data-visit]').filter({ hasText: first });
  await expect(block).toContainText(`${first} M.`, { timeout: 60_000 });
  await expect(block).not.toContainText('Martinez');

  const panel = page.locator('[data-visit-panel]');
  await expect(async () => {
    if (!(await panel.isVisible())) await block.click();
    await expect(panel).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  await expect(panel).not.toContainText('Martinez');
  const masked = panel.locator('[data-private="phone"]');
  await expect(masked).toHaveText(new RegExp(`•••• ${phone.slice(-4)}$`));
  await expect(panel).not.toContainText(phone);

  const { violations } = await new AxeBuilder({ page })
    .include('[data-visit-panel]')
    .analyze();
  expect(
    violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)
  ).toEqual([]);

  await masked.click();
  await expect(
    panel.locator(`a[href$="${phone}"]`),
    'the number, once tapped'
  ).toBeVisible();
});

test('covers itself after 2 minutes idle, and signs out after 30', async ({
  page,
}) => {
  const business = await seededBusiness();
  await page.clock.install();
  // Blank for every page, so a time in it means this page's idle watch runs.
  await page.addInitScript(() =>
    window.localStorage.removeItem('lumina-last-active')
  );
  await signInShared(page);
  await openToday(page, business.slug);
  // The idle watch loads after the page, on a shared device only. Moving the
  // clock while code is still loading fails the page: to webpack, that code
  // has taken 2 minutes to arrive. It keeps a script tag up for each piece it
  // is waiting on.
  await page.waitForFunction(
    () =>
      window.localStorage.getItem('lumina-last-active') !== null &&
      !document.querySelector('script[data-webpack]'),
    undefined,
    { timeout: 60_000 }
  );

  const screen = page.locator('[data-privacy-screen]');
  await expect(screen).toHaveCount(0);
  await page.clock.fastForward('02:01');
  await expect(screen).toBeVisible();
  await expect(screen).toContainText('Tap anywhere to continue');
  // Not under the screen, gone: nothing of the day is left to read.
  await expect(page.locator('[data-today]')).toBeHidden();

  // One tap lifts it, and the day is back where it was.
  await screen.click();
  await expect(screen).toHaveCount(0);
  await expect(page.locator('[data-today]')).toBeVisible();

  // The last minute is counted down, then the session ends.
  await page.clock.fastForward('29:01');
  await expect(screen.getByRole('alert')).toContainText('Signing out in');
  await page.clock.fastForward('01:00');
  await page.waitForURL(/\/auth\/signin/, { timeout: 30_000 });
  const session = await (await page.request.get('/api/auth/session')).json();
  expect(session?.user ?? null).toBeNull();
});

test('can’t be reopened after 30 minutes with the wifi down, and signs out once it is back', async ({
  page,
}) => {
  const business = await seededBusiness();
  await page.clock.install();
  await signInShared(page);
  // Blank, so a time in it means the idle watch runs on the page opened next.
  await page.evaluate(() =>
    window.localStorage.removeItem('lumina-last-active')
  );
  await openToday(page, business.slug);
  // Nothing still loading either: see the test above.
  const watching = async () => {
    await page.waitForLoadState('networkidle');
    await page.waitForFunction(
      () =>
        window.localStorage.getItem('lumina-last-active') !== null &&
        !document.querySelector('script[data-webpack]'),
      undefined,
      { timeout: 60_000 }
    );
  };
  await watching();
  const screen = page.locator('[data-privacy-screen]');

  // A reload doesn't start the count again.
  await page.clock.fastForward('20:00');
  await expect(screen).toBeVisible();
  await page.reload();
  await expect(screen).toBeVisible({ timeout: 60_000 });
  await watching();

  await page.route('**/api/auth/signout', route => route.abort());
  await page.clock.fastForward('10:01');
  await expect(screen).toContainText('Still signing out');
  await screen.click();
  await page.keyboard.press('Enter');
  await expect(screen).toBeVisible();
  await expect(page.locator('[data-today]')).toBeHidden();

  // Nor does a reload, with the session itself still alive.
  await page.reload();
  await expect(screen).toContainText('Still signing out', { timeout: 60_000 });
  await screen.click();
  await expect(screen).toBeVisible();

  await page.unroute('**/api/auth/signout');
  await page.clock.fastForward('00:11');
  await page.waitForURL(/\/auth\/signin/, { timeout: 30_000 });
  const session = await (await page.request.get('/api/auth/session')).json();
  expect(session?.user ?? null).toBeNull();

  // What that session left behind doesn't sign the next one out.
  await signInShared(page);
  await openToday(page, business.slug);
  await watching();
  await page.clock.fastForward('02:01');
  await expect(screen).toContainText('Tap anywhere to continue');
});

test('stays signed out when an answer already on its way brings the session back', async ({
  page,
}) => {
  const business = await seededBusiness();
  await signInShared(page);
  await openToday(page, business.slug);
  const session = async () =>
    (await (await page.request.get('/api/auth/session')).json())?.user ?? null;
  expect(await session()).not.toBeNull();
  const before = (await page.context().cookies()).filter(cookie =>
    cookie.name.includes('session-token')
  );
  expect(before).not.toHaveLength(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/auth\/signin/, { timeout: 30_000 });

  // Every answer renews the session cookie. Today refreshes itself each
  // minute, and one that lands after signing out hands the cookie back.
  await page.context().addCookies(before);
  expect(await session()).toBeNull();
  await page.context().addCookies(before);
  await page.goto(`/dashboard/${business.slug}`);
  await expect(page).toHaveURL(/\/auth\/signin/);

  // And the next person can still sign in on it.
  await signInShared(page);
  expect(await session()).not.toBeNull();
});
