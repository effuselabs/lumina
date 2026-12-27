import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { DEMO_EMMA_EMAIL, DEMO_PASSWORD } from '../prisma/demo-accounts';
import { signInAsOwner } from './support/sign-in';
import { seededBusiness } from './support/seeded-business';

/**
 * Staff (#164): the team as a rota, and a stylist's own week changed from
 * it (#232) and read back by the rota and the database. A stylist sees the
 * rota but no pay and nothing to change.
 */

const prisma = new PrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

async function openStaff(page: Page, slug: string) {
  await page.goto(`/dashboard/${slug}/staff`);
  await expect(page.locator('[data-stylist]').first()).toBeVisible({
    timeout: 60_000,
  });
}

/** Open a stylist's sheet; again until it opens, as before hydration it can't. */
async function openStylist(page: Page, name: string) {
  const sheet = page.locator('[data-stylist-sheet]');
  await expect(async () => {
    if (!(await sheet.isVisible())) {
      await page.locator(`[data-stylist="${name}"] button`).click();
    }
    await expect(sheet).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  return sheet;
}

test('the owner gives a stylist a day they didn’t work, and the rota follows', async ({
  page,
}) => {
  const business = await seededBusiness();
  // A stylist with a day off, and that day: changed back afterwards, since
  // other specs book against the seeded rota.
  const stylists = await prisma.staff.findMany({
    where: { businessId: business.id, isActive: true },
    select: {
      id: true,
      displayName: true,
      staffAvailability: {
        select: { dayOfWeek: true, startTime: true, endTime: true },
      },
    },
    orderBy: { displayName: 'desc' },
  });
  const stylist = stylists.find(each => each.staffAvailability.length < 7);
  if (!stylist) throw new Error('The seed has no stylist with a day off');
  const off = [0, 1, 2, 3, 4, 5, 6].find(
    day => !stylist.staffAvailability.some(row => row.dayOfWeek === day)
  );
  if (off === undefined) throw new Error('No day off found');
  const before = stylist.staffAvailability;

  try {
    await signInAsOwner(page);
    await openStaff(page, business.slug);
    const row = page.locator(`[data-stylist="${stylist.displayName}"]`);
    const pattern = await row.locator('[data-week]').getAttribute('data-week');
    expect(pattern?.[off]).toBe('0');

    const sheet = await openStylist(page, stylist.displayName);
    await expect(sheet.getByText('Pay', { exact: true })).toBeVisible();
    await expect(sheet).not.toContainText('null');
    await sheet.getByRole('switch', { name: `Works on ${DAYS[off]}` }).click();
    await sheet.getByLabel(`${DAYS[off]} starts`).fill('10:00');
    await sheet.getByLabel(`${DAYS[off]} finishes`).fill('14:00');
    await sheet.getByRole('button', { name: 'Save hours' }).click();
    await expect(sheet.getByRole('status')).toHaveText('Saved', {
      timeout: 30_000,
    });

    await expect
      .poll(async () =>
        prisma.staffAvailability.findFirst({
          where: { staffId: stylist.id, dayOfWeek: off },
          select: { startTime: true, endTime: true },
        })
      )
      .toEqual({ startTime: '10:00', endTime: '14:00' });
    // The rota, refreshed from the server, marks the day.
    await expect
      .poll(
        async () =>
          (await row.locator('[data-week]').getAttribute('data-week'))?.[off]
      )
      .toBe('1');

    const { violations } = await new AxeBuilder({ page })
      .include('[data-stylist-sheet]')
      .analyze();
    expect(
      violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)
    ).toEqual([]);
  } finally {
    await prisma.staffAvailability.deleteMany({
      where: { staffId: stylist.id, isRecurring: true },
    });
    await prisma.staffAvailability.createMany({
      data: before.map(row => ({
        ...row,
        staffId: stylist.id,
        businessId: business.id,
        isRecurring: true,
      })),
    });
  }
});

test('the owner changes a stylist’s title and makes them a manager', async ({
  page,
}) => {
  const business = await seededBusiness();
  const stylist = await prisma.staff.findFirstOrThrow({
    where: {
      businessId: business.id,
      isActive: true,
      user: {
        // From the seed: other specs add stylists, and take them away again.
        AND: [
          { email: { not: DEMO_EMMA_EMAIL } },
          { email: { not: { endsWith: '@example.test' } } },
        ],
        businesses: { some: { businessId: business.id, role: 'STAFF' } },
      },
    },
    select: { id: true, displayName: true, title: true, userId: true },
    orderBy: { displayName: 'desc' },
  });
  const membership = {
    businessId_userId: { businessId: business.id, userId: stylist.userId! },
  };

  try {
    await signInAsOwner(page);
    await openStaff(page, business.slug);
    const sheet = await openStylist(page, stylist.displayName);
    await sheet.getByRole('button', { name: 'Edit details and pay' }).click();
    const dialog = page.getByRole('dialog', { name: /edit/i });
    await dialog.getByLabel('Title').fill('Colour director');
    await dialog.getByLabel('Role').selectOption('Manager');
    await dialog.getByRole('button', { name: 'Save details' }).click();
    await expect(dialog).toHaveCount(0);

    expect(
      await prisma.staff.findUnique({
        where: { id: stylist.id },
        select: { title: true },
      })
    ).toEqual({ title: 'Colour director' });
    expect(
      await prisma.businessUser.findUnique({
        where: membership,
        select: { role: true },
      })
    ).toEqual({ role: 'MANAGER' });
  } finally {
    await prisma.staff.update({
      where: { id: stylist.id },
      data: { title: stylist.title },
    });
    await prisma.businessUser.update({
      where: membership,
      data: { role: 'STAFF' },
    });
  }
});

test('a stylist sees the rota, but no pay and nothing to change', async ({
  page,
}) => {
  const business = await seededBusiness();
  await page.goto('/auth/signin');
  await page.locator('#email').fill(DEMO_EMMA_EMAIL);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });

  await openStaff(page, business.slug);
  await expect(
    page.getByRole('button', { name: 'Invite a stylist' })
  ).toHaveCount(0);
  const name = await page
    .locator('[data-stylist]')
    .first()
    .getAttribute('data-stylist');
  const sheet = await openStylist(page, name ?? '');
  await expect(sheet.getByRole('switch')).toHaveCount(0);
  await expect(sheet.getByText('Pay', { exact: true })).toHaveCount(0);
  await expect(sheet).not.toContainText('commission');
});

test('passes axe in both themes', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate(
      picked => window.localStorage.setItem('lumina-theme', picked),
      theme
    );
    await openStaff(page, business.slug);
    const { violations } = await new AxeBuilder({ page })
      .include('main')
      .analyze();
    expect(
      violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`),
      theme
    ).toEqual([]);
  }
});
