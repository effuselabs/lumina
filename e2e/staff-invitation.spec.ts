import type { Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { expectNoViolations } from './support/axe';
import { waitForEmail } from './support/outbox';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, newContext, test } from './support/test';

/**
 * An owner invites a stylist, the stylist gets the email, joins from it and
 * signs in (#247). Nobody could before: the email was never sent, and joining
 * failed for everyone.
 */

const prisma = new PrismaClient();
test.afterAll(async () => {
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

const address = () =>
  `invited-${Date.now()}-${test.info().project.name.replace(/\W/g, '').toLowerCase()}@example.test`;

async function invite(page: Page, slug: string, email: string) {
  await page.goto(`/dashboard/${slug}/staff`);
  const dialog = page.getByRole('dialog');
  // Before hydration a click does nothing, so again until it opens.
  await expect(async () => {
    if (!(await dialog.isVisible())) {
      await page.getByRole('button', { name: 'Invite a stylist' }).click();
    }
    await expect(dialog).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  await dialog.getByLabel('Email').fill(email);
  await dialog.getByLabel('Name clients see').fill('Mia');
  // What the terms come to, before anything is sent.
  await expect(dialog).toContainText(
    'they keep $500 and the salon keeps $500.'
  );
  await dialog.getByLabel(/a note to them/i).fill('See you Tuesday.');
  await dialog.getByRole('button', { name: 'Send invitation' }).click();
}

test('an invited stylist gets the email, joins from it and signs in', async ({
  page,
  browser,
}) => {
  const business = await seededBusiness();
  const email = address();
  const password = `join-${Date.now()}-password`;

  try {
    await signInAsOwner(page);
    await invite(page, business.slug, email);
    await expect(page.getByText(`Invitation sent to ${email}`)).toBeVisible({
      timeout: 30_000,
    });
    const row = page.locator(`[data-invitation="${email}"]`);
    await expect(row).toContainText('Emailed.', { timeout: 30_000 });
    await expectNoViolations(page, 'main');

    const sent = await waitForEmail({
      to: email,
      templateType: 'staff_invitation',
    });
    expect(sent.text).toContain('See you Tuesday.');
    const link = sent.text.match(/https?:\/\/\S+#token=\S+/)?.[0];
    if (!link) throw new Error('The email has no link to join with');

    // The stylist, on their own device.
    const theirs = await newContext(browser);
    try {
      const stylist = await theirs.newPage();
      const requested: string[] = [];
      stylist.on('request', request => requested.push(request.url()));
      await stylist.goto(link);
      await expect(stylist.getByText('See you Tuesday.')).toBeVisible({
        timeout: 60_000,
      });
      await expectNoViolations(stylist, 'main');
      await stylist.getByLabel('Your full name').fill('Mia Chen');
      await stylist.getByLabel('Choose a password').fill(password);
      await stylist.getByRole('button', { name: /^join /i }).click();
      await expect(
        stylist.getByRole('heading', { name: /^you’ve joined/i })
      ).toBeVisible({ timeout: 30_000 });
      // No address asked for holds the token, so no request log can.
      const token = link.split('#token=')[1];
      expect(
        requested.filter(url => url.split('#')[0].includes(token))
      ).toEqual([]);

      await stylist.getByRole('link', { name: 'Sign in' }).click();
      await stylist.locator('#email').fill(email);
      await stylist.locator('#password').fill(password);
      await stylist.getByRole('button', { name: /^sign in$/i }).click();
      await stylist.waitForURL(new RegExp(`/dashboard/${business.slug}`), {
        timeout: 60_000,
      });
    } finally {
      await theirs.close();
    }

    // On the team, and no longer waiting.
    await page.reload();
    await expect(page.locator('[data-stylist="Mia"]')).toBeVisible();
    await expect(row).toHaveCount(0);
  } finally {
    // The stylist outlives their account, so first.
    await prisma.staff.deleteMany({ where: { user: { email } } });
    await prisma.user.deleteMany({ where: { email } });
    await prisma.staffInvitation.deleteMany({ where: { email } });
  }
});

test('with no email sent, the owner is told and given the link', async ({
  page,
}) => {
  const business = await seededBusiness();
  const email = address();
  const link = 'http://localhost:3000/auth/staff-invite#token=only-for-them';
  // The test server can always "send". One that can't answers like this
  // (__tests__/api/staff-invitations.test.ts).
  await page.route('**/api/businesses/*/invitations', route =>
    route.fulfill({
      status: 201,
      json: {
        id: 'x',
        email,
        delivery: 'not_set_up',
        until: 'January 2',
        link,
      },
    })
  );
  await signInAsOwner(page);
  await invite(page, business.slug, email);

  const dialog = page.locator('[data-invitation-link]');
  await expect(dialog).toContainText('can’t send email yet');
  await expect(dialog).toContainText(link);
  await expect(page.getByText(/invitation sent/i)).toHaveCount(0);
  await expectNoViolations(page, '[data-invitation-link]');
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toHaveCount(0);
});

test('an invitation can be cancelled, and its link stops working', async ({
  page,
}) => {
  const business = await seededBusiness();
  const email = address();
  const owner = await prisma.businessUser.findFirstOrThrow({
    where: { businessId: business.id, role: 'OWNER' },
  });
  const token = `cancel-${email}`;
  await prisma.staffInvitation.create({
    data: {
      businessId: business.id,
      invitedBy: owner.userId,
      email,
      token,
      expiresAt: new Date(Date.now() + 3_600_000),
      staffData: { displayName: 'Mia', employmentType: 'COMMISSION' },
    },
  });
  try {
    await signInAsOwner(page);
    await page.goto(`/dashboard/${business.slug}/staff`);
    const row = page.locator(`[data-invitation="${email}"]`);
    await expect(row).toContainText('Not emailed.');
    await expect(async () => {
      await row
        .getByRole('button', { name: /^cancel/i })
        .click({ timeout: 2_000 });
      await expect(row).toHaveCount(0, { timeout: 2_000 });
    }).toPass({ timeout: 60_000 });
    // Saved at once, not when the message goes: it stays while a pointer
    // rests on it, and the link would go on working.
    const status = async () =>
      (await prisma.staffInvitation.findFirstOrThrow({ where: { email } }))
        .status;
    await expect.poll(status, { timeout: 20_000 }).toBe('CANCELLED');
    const undo = page.getByRole('button', { name: 'Undo' });
    await undo.click();
    await expect(row).toBeVisible();
    expect(await status()).toBe('PENDING');
    await row.getByRole('button', { name: /^cancel/i }).click();
    await expect.poll(status, { timeout: 20_000 }).toBe('CANCELLED');

    await page.goto(`/auth/staff-invite#token=${token}`);
    await expect(page.getByRole('alert').first()).toContainText(
      'used or cancelled'
    );
  } finally {
    await prisma.staffInvitation.deleteMany({ where: { email } });
  }
});

test('someone taken off the team is out at once, and can be invited back', async ({
  page,
  browser,
}) => {
  const business = await seededBusiness();
  const email = address();
  const password = `leave-${Date.now()}-password`;
  const name = `Noor ${test.info().project.name}`;
  const { id: userId } = await prisma.user.create({
    data: {
      email,
      name,
      password: await hash(password, 4),
      businesses: { create: { businessId: business.id, role: 'STAFF' } },
      stylistAt: {
        create: {
          businessId: business.id,
          firstName: 'Noor',
          lastName: 'Haddad',
          displayName: name,
        },
      },
    },
    select: { id: true },
  });

  const theirs = await newContext(browser);
  try {
    const stylist = await theirs.newPage();
    await stylist.goto('/auth/signin');
    await stylist.locator('#email').fill(email);
    await stylist.locator('#password').fill(password);
    await stylist.getByRole('button', { name: /^sign in$/i }).click();
    await stylist.waitForURL(new RegExp(`/dashboard/${business.slug}`), {
      timeout: 60_000,
    });
    const day = `/api/businesses/${business.id}/desk`;
    expect((await stylist.request.get(day)).status()).toBe(200);

    await signInAsOwner(page);
    await page.goto(`/dashboard/${business.slug}/staff`);
    const sheet = page.locator('[data-stylist-sheet]');
    await expect(async () => {
      if (!(await sheet.isVisible())) {
        await page.locator(`[data-stylist="${name}"] button`).click();
      }
      await expect(sheet).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 60_000 });
    await sheet.getByRole('button', { name: 'Remove from the team' }).click();
    const question = page.getByRole('alertdialog');
    await expect(question).toContainText('clients can’t book them');
    await expectNoViolations(page, '[role="alertdialog"]');
    await question
      .getByRole('button', { name: 'Remove from the team' })
      .click();
    await expect(page.getByText(`${name} is off the team`)).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.locator(`[data-stylist="${name}"]`)).toContainText(
      'No longer active'
    );

    // Still signed in, with nothing left to open.
    expect((await stylist.request.get(day)).status()).toBe(403);

    // Back, on the same staff row, so their history is still theirs.
    const invited = await page.request.post(
      `/api/businesses/${business.id}/invitations`,
      {
        data: {
          email,
          displayName: name,
          employmentType: 'COMMISSION',
          commissionRate: 50,
        },
      }
    );
    expect(invited.status()).toBe(201);
    const { token } = await prisma.staffInvitation.findFirstOrThrow({
      where: { email },
      select: { token: true },
    });
    const joined = await stylist.request.post('/api/staff/invite/accept', {
      data: { token, password },
    });
    expect(joined.status()).toBe(201);
    expect((await stylist.request.get(day)).status()).toBe(200);
    expect(
      await prisma.staff.findUnique({
        where: { businessId_userId: { businessId: business.id, userId } },
        select: { isActive: true, endDate: true },
      })
    ).toEqual({ isActive: true, endDate: null });
  } finally {
    await theirs.close();
    // The stylist outlives their account, so first.
    await prisma.staff.deleteMany({ where: { user: { email } } });
    await prisma.user.deleteMany({ where: { email } });
    await prisma.staffInvitation.deleteMany({ where: { email } });
  }
});
