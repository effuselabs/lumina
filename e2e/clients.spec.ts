import AxeBuilder from '@axe-core/playwright';
import { type Page } from '@playwright/test';
import { expect, test } from './support/test';
import { PrismaClient } from '@prisma/client';
import { signInAsOwner } from './support/sign-in';
import { seededBusiness } from './support/seeded-business';

/**
 * Clients (#164): the client book searched, a client opened with their
 * visits, a new client added and changed from the same sheet, a phone
 * number already in the book named rather than refused, and a shared
 * front-desk device shown initials with nothing to change (#163).
 */

const prisma = new PrismaClient();
const STAMP = Date.now().toString().slice(-7);
const FIRST = `Booktest${STAMP}`;

test.afterAll(async () => {
  await prisma.client.deleteMany({
    where: { firstName: { startsWith: 'Booktest' } },
  });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

async function openClients(page: Page, slug: string, query = '') {
  await page.goto(
    `/dashboard/${slug}/clients${query ? `?q=${encodeURIComponent(query)}` : ''}`
  );
  await expect(page.getByRole('heading', { name: 'Clients' })).toBeVisible({
    timeout: 60_000,
  });
}

/** Click until the sheet opens: before hydration a click does nothing. */
async function openSheet(page: Page, click: () => Promise<void>) {
  const sheet = page.locator('[data-client-sheet]');
  await expect(async () => {
    if (!(await sheet.isVisible())) await click();
    await expect(sheet).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  return sheet;
}

/** A seeded client with visits behind them. */
async function regular(businessId: string) {
  const client = await prisma.client.findFirst({
    where: {
      businessId,
      phone: { not: null },
      appointments: { some: { status: 'COMPLETED' } },
    },
    orderBy: { firstName: 'asc' },
    select: { id: true, firstName: true, lastName: true, phone: true },
  });
  if (!client?.phone) throw new Error('The seed has no client with visits');
  return { ...client, phone: client.phone };
}

test('finds a client and opens their visits', async ({ page }) => {
  const business = await seededBusiness();
  const client = await regular(business.id);
  await signInAsOwner(page);
  await openClients(page, business.slug);

  const search = page.getByLabel('Find a client by name, phone or email');
  // Typing before hydration is lost: again until the address follows.
  await expect(async () => {
    await search.fill(`${client.firstName} ${client.lastName}`);
    await expect(page).toHaveURL(/\?q=/, { timeout: 3_000 });
  }).toPass({ timeout: 30_000 });
  const row = page.locator(`[data-client="${client.id}"]`);
  await expect(row).toBeVisible();
  await expect(row).toContainText(/\d+ visits?, /);

  const sheet = await openSheet(page, () => row.getByRole('button').click());
  await expect(
    sheet.getByRole('heading', {
      name: `${client.firstName} ${client.lastName}`,
    })
  ).toBeVisible();
  await expect(
    sheet.getByRole('heading', { name: 'Past visits' })
  ).toBeVisible();
  await expect(
    sheet.getByRole('button', { name: 'Book a visit' })
  ).toBeVisible();

  const { violations } = await new AxeBuilder({ page })
    .include('[data-client-sheet]')
    .analyze();
  expect(
    violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)
  ).toEqual([]);
});

test('adds a client, changes them, and names a phone already in the book', async ({
  page,
}) => {
  const business = await seededBusiness();
  const existing = await regular(business.id);
  await signInAsOwner(page);
  await openClients(page, business.slug, FIRST);

  // The empty search offers to add what was typed, as their first name.
  const sheet = await openSheet(page, () =>
    page.getByRole('button', { name: `Add “${FIRST}” as a client` }).click()
  );
  await expect(sheet.getByLabel('First name')).toHaveValue(FIRST);
  await sheet.getByLabel('Last name').fill('Lee');

  // A phone someone else has: said, with the way to them.
  await sheet.getByLabel('Phone').fill(existing.phone);
  await sheet.getByRole('button', { name: 'Add client' }).click();
  await expect(sheet.getByRole('alert')).toContainText(
    'Another client already has this phone number.'
  );
  await expect(sheet.getByLabel('Phone')).toBeFocused();

  const phone = `204555${STAMP.slice(-4)}`;
  await sheet.getByLabel('Phone').fill(phone);
  await sheet.getByRole('button', { name: 'Add client' }).click();
  await expect(
    sheet.getByRole('heading', { name: `${FIRST} Lee` })
  ).toBeVisible();
  await expect(sheet).toContainText('no visits yet');

  const saved = await prisma.client.findFirst({
    where: { businessId: business.id, firstName: FIRST },
    select: { phone: true, emailMarketing: true },
  });
  expect(saved).toEqual({ phone: `+1${phone}`, emailMarketing: false });

  await sheet.getByRole('button', { name: 'Edit details' }).click();
  await sheet.getByLabel('Notes').fill('Likes the 9 AM slot');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await expect(sheet.getByText('Likes the 9 AM slot')).toBeVisible();

  // The book behind the sheet has them too.
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-client]')).toContainText([`${FIRST} Lee`]);
});

test('a shared device shows initials, masks phones, and changes nothing', async ({
  page,
  baseURL,
}) => {
  const business = await seededBusiness();
  const client = await regular(business.id);
  await signInAsOwner(page);
  await page
    .context()
    .addCookies([
      { name: 'lumina-shared-device', value: '1', url: baseURL ?? '' },
    ]);
  await openClients(page, business.slug, client.firstName);

  const row = page.locator(`[data-client="${client.id}"]`);
  await expect(row).toContainText(`${client.firstName} ${client.lastName[0]}.`);
  await expect(row).not.toContainText(client.lastName);

  const sheet = await openSheet(page, () => row.getByRole('button').click());
  await expect(sheet.getByRole('heading', { level: 2 })).toHaveText(
    `${client.firstName} ${client.lastName[0]}.`
  );
  await expect(sheet.getByRole('button', { name: 'Edit details' })).toHaveCount(
    0
  );
  await expect(sheet.locator('[data-private="phone"]')).toContainText('••••');
});

test('passes axe in both themes', async ({ page }) => {
  const business = await seededBusiness();
  await signInAsOwner(page);
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate(
      picked => window.localStorage.setItem('lumina-theme', picked),
      theme
    );
    await openClients(page, business.slug);
    await expect(page.locator('[data-client]').first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .include('main')
      .analyze();
    expect(
      violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`),
      theme
    ).toEqual([]);
  }
});
