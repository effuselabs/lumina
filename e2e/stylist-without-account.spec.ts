import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { expectNoViolations } from './support/axe';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, newContext, test } from './support/test';

/**
 * A stylist is not an account (#276): one can be added by name and given a
 * sign-in later, and one person can work at two salons.
 */

const prisma = new PrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

const project = () => test.info().project.name.replace(/\W/g, '');

test('a stylist is added by name, bookable at once, and signs in later as the same stylist', async ({
  page,
  browser,
}) => {
  const business = await seededBusiness();
  const name = `Kit ${project()} ${Date.now()}`;
  const email = `kit-${project().toLowerCase()}-${Date.now()}@example.test`;
  const password = `kit-${Date.now()}-password`;
  const where = { businessId: business.id, displayName: name };

  try {
    await signInAsOwner(page);
    await page.goto(`/dashboard/${business.slug}/staff`);
    const sheet = page.getByRole('dialog');
    await expect(async () => {
      if (!(await sheet.isVisible())) {
        await page.getByRole('button', { name: 'Add a stylist' }).click();
      }
      await expect(sheet).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    await sheet.getByRole('button', { name: 'Add stylist' }).click();
    await expect(sheet.getByRole('alert')).toHaveText('Enter a name.');
    await expectNoViolations(page, '[role="dialog"]');
    await sheet.getByLabel('Name').fill(name);
    await sheet.getByRole('button', { name: 'Add stylist' }).click();
    // The first call of a route is compiled as it is made.
    await expect(page.getByText(`${name} is on the calendar`)).toBeVisible({
      timeout: 30_000,
    });

    const added = await prisma.staff.findFirstOrThrow({
      where,
      select: {
        id: true,
        userId: true,
        services: { select: { serviceId: true } },
        staffAvailability: { select: { dayOfWeek: true } },
      },
    });
    expect(added.userId).toBeNull();
    expect(added.services.length).toBeGreaterThan(0);
    expect(added.staffAvailability.length).toBeGreaterThan(0);

    // Clients and the desk can book them: the desk's list has them.
    const desk = await page.request.get(`/api/businesses/${business.id}/desk`);
    expect(JSON.stringify(await desk.json())).toContain(name);

    // Later, a sign-in of their own.
    const row = page.locator(`[data-stylist="${name}"]`);
    await row.getByRole('button').click();
    const stylistSheet = page.locator('[data-stylist-sheet]');
    await stylistSheet.getByLabel('Email').fill(email);
    await expectNoViolations(page, '[data-stylist-sheet]');
    await stylistSheet
      .getByRole('button', { name: 'Invite', exact: true })
      .click();
    await expect(page.getByText(`Invitation sent to ${email}`)).toBeVisible();

    const { token } = await prisma.staffInvitation.findFirstOrThrow({
      where: { email },
      select: { token: true },
    });
    const theirs = await newContext(browser);
    try {
      const joined = await theirs.request.post('/api/staff/invite/accept', {
        data: { token, password },
      });
      expect(joined.status()).toBe(201);
    } finally {
      await theirs.close();
    }
    const linked = await prisma.staff.findMany({
      where,
      select: { id: true, user: { select: { email: true } } },
    });
    expect(linked).toEqual([{ id: added.id, user: { email } }]);
  } finally {
    await prisma.staff.deleteMany({ where });
    await prisma.user.deleteMany({ where: { email } });
    await prisma.staffInvitation.deleteMany({ where: { email } });
  }
});

test('one person works at two salons and switches between them', async ({
  page,
}) => {
  const business = await seededBusiness();
  const stamp = `${project().toLowerCase()}-${Date.now()}`;
  const email = `rents-${stamp}@example.test`;
  const password = `rents-${stamp}`;
  const other = await prisma.business.create({
    data: { name: 'Second Chair', slug: `second-chair-${stamp}` },
    select: { id: true, slug: true },
  });
  const stylist = {
    firstName: 'Rae',
    lastName: 'Olsen',
    displayName: `Rae ${stamp}`,
  };

  try {
    await prisma.user.create({
      data: {
        email,
        name: 'Rae Olsen',
        password: await hash(password, 4),
        businesses: {
          create: [
            { businessId: business.id, role: 'STAFF' },
            { businessId: other.id, role: 'STAFF' },
          ],
        },
        stylistAt: {
          create: [
            { businessId: business.id, ...stylist },
            { businessId: other.id, ...stylist },
          ],
        },
      },
    });

    await page.goto('/auth/signin');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.getByRole('button', { name: /^sign in$/i }).click();
    await expect(
      page.getByRole('heading', { name: 'Which salon?' })
    ).toBeVisible({ timeout: 60_000 });
    await expectNoViolations(page, 'main');
    await page.getByRole('link', { name: 'Second Chair' }).click();
    await page.waitForURL(`**/dashboard/${other.slug}`, { timeout: 60_000 });

    await page.getByRole('link', { name: 'Switch salon' }).click();
    await page.getByRole('link', { name: business.name }).click();
    await page.waitForURL(`**/dashboard/${business.slug}`, {
      timeout: 60_000,
    });
  } finally {
    await prisma.staff.deleteMany({ where: { user: { email } } });
    await prisma.user.deleteMany({ where: { email } });
    await prisma.business.delete({ where: { id: other.id } });
  }
});
