import type { Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { randomUUID } from 'crypto';
import { expectNoViolations } from './support/axe';
import { emailsTo, waitForEmail } from './support/outbox';
import { expect, newContext, test } from './support/test';

/**
 * A manager who has forgotten their password chooses a new one from an email
 * (#166). The browser still signed in with the old one is signed out, and the
 * link works once.
 */

const prisma = new PrismaClient();
const stamp = randomUUID().slice(0, 8);
const email = `forgot-${stamp}@example.test`;
const slug = `forgot-${stamp}`;
const OLD = `old-${stamp}`;
const NEW = `new-${stamp}`;

test.beforeAll(async () => {
  await prisma.business.create({
    data: {
      name: `Forgot Salon ${stamp}`,
      slug,
      users: {
        create: {
          role: 'OWNER',
          user: {
            create: {
              email,
              name: 'Fern',
              role: 'OWNER',
              password: await hash(OLD, 4),
            },
          },
        },
      },
    },
  });
});
test.afterAll(async () => {
  await prisma.business.deleteMany({ where: { slug } });
  await prisma.user.deleteMany({ where: { email } });
  await prisma.$disconnect();
});

async function signIn(page: Page, password: string) {
  await page.goto('/auth/signin');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
}

/** Fill and send until something answers: before hydration, nothing does. */
async function submit(page: Page, field: string, value: string, sent: string) {
  const heading = page.getByRole('heading', { name: sent });
  await expect(async () => {
    await page.locator(field).fill(value, { timeout: 2_000 });
    await page.locator('form button[type=submit]').click({ timeout: 2_000 });
    await expect(heading).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
  await expect(heading).toBeFocused();
}

test('choosing a new password from the email', async ({ page, browser }) => {
  test.setTimeout(120_000);

  // Somewhere they are still signed in.
  const elsewhere = await newContext(browser);
  try {
    const old = await elsewhere.newPage();
    await signIn(old, OLD);
    await old.waitForURL(/\/dashboard\//, { timeout: 30_000 });

    await page.goto('/auth/signin');
    await page.getByRole('link', { name: 'Forgot it?' }).click();
    await expect(
      page.getByRole('heading', { name: 'Forgotten your password?' })
    ).toBeVisible();
    await expectNoViolations(page, 'main');
    await submit(page, '#email', email, 'Check your email');
    await expectNoViolations(page, 'main');

    const sent = await waitForEmail({
      to: email,
      templateType: 'password_reset',
    });
    const link = sent.text.match(/https?:\/\/\S+#token=\S+/)?.[0] ?? '';
    await page.goto(link);
    await expectNoViolations(page, 'main');
    await submit(page, '#password', NEW, 'Your password is changed');

    // The old session is over, on the next thing it asks for.
    await old.goto(`/dashboard/${slug}`);
    await expect(old.getByRole('button', { name: /^sign in$/i })).toBeVisible({
      timeout: 30_000,
    });
    expect(new URL(old.url()).pathname).toBe('/auth/signin');
    await signIn(old, OLD);
    await expect(old.getByText("password don't match")).toBeVisible();
    await signIn(old, NEW);
    await old.waitForURL(/\/dashboard\//, { timeout: 30_000 });

    // Used, so it opens nothing more. A new page: only the hash would change.
    const again = await page.context().newPage();
    await again.goto(link);
    await expect(async () => {
      await again.locator('#password').fill(`${NEW}-again`);
      await again.getByRole('button', { name: 'Save password' }).click();
      await expect(
        again.getByText('This link has been used or has run out.')
      ).toBeVisible({ timeout: 5_000 });
    }).toPass({ timeout: 30_000 });
    await expectNoViolations(again, 'main');
  } finally {
    await elsewhere.close();
  }
});

test('asking for someone who has no account says the same', async ({
  page,
}) => {
  const stranger = `nobody-${randomUUID().slice(0, 8)}@example.test`;
  await page.goto('/auth/forgot-password');
  await submit(page, '#email', stranger, 'Check your email');
  expect(await emailsTo({ to: stranger })).toEqual([]);
});
