import type { Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import {
  DEMO_EMMA_EMAIL,
  DEMO_MIKE_EMAIL,
  DEMO_OWNER_EMAIL,
  DEMO_PASSWORD,
} from '../prisma/demo-accounts';
import { SHARED_DEVICE_COOKIE } from '../lib/device/shared-device';
import { expectNoViolations } from './support/axe';
import {
  STEP_TRANSITION_TIMEOUT,
  chooseService,
  fillDetails,
  selectOpenDate,
} from './support/booking-page';
import { emailsTo, waitForEmail } from './support/outbox';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';
import { expect, test } from './support/test';

/**
 * Allergies and health have a place of their own (#283): the client says it
 * when booking, their stylist, the owner and managers see it, and the rest of
 * the team, shared devices and every email don't.
 */

const prisma = new PrismaClient();
const made: string[] = [];
test.afterAll(async () => {
  await prisma.appointment.deleteMany({ where: { clientId: { in: made } } });
  await prisma.client.deleteMany({ where: { id: { in: made } } });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

async function signIn(page: Page, email: string) {
  // Off the page first: an answer still on its way renews the session, and
  // would sign the last person back in.
  await page.goto('about:blank');
  await page.context().clearCookies();
  await page.goto('/auth/signin');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL(/\/dashboard\/[^/]+/, { timeout: 30_000 });
}

test('shows an allergy to the stylist and the owner, and to nobody else', async ({
  page,
}) => {
  const business = await seededBusiness();
  const date = await nextOpenDate(business.id, 28 + projectIndex());
  // Emma's or Mike's, so one is the stylist and the other isn't.
  const { staff, service } = await prisma.staffService.findFirstOrThrow({
    where: {
      staff: {
        businessId: business.id,
        isActive: true,
        user: { email: { in: [DEMO_EMMA_EMAIL, DEMO_MIKE_EMAIL] } },
        ...rosteredOn(date),
      },
      service: { isActive: true, duration: { lte: 60 } },
    },
    orderBy: [{ staffId: 'asc' }, { serviceId: 'asc' }],
    select: {
      staff: {
        select: { displayName: true, user: { select: { email: true } } },
      },
      service: { select: { name: true } },
    },
  });
  const theirs = staff.user!.email;
  const other = theirs === DEMO_EMMA_EMAIL ? DEMO_MIKE_EMAIL : DEMO_EMMA_EMAIL;

  const stamp = `${Date.now()}${projectIndex()}`;
  const secret = `Reacts to PPD > 0.5% ${stamp}`;
  const email = `health-${stamp}@example.test`;

  // Booked online, with the stylist chosen.
  await page.goto(`/book/${business.id}`);
  await chooseService(page, service.name);
  await selectOpenDate(page, date);
  await page.locator('label').filter({ hasText: staff.displayName }).click();
  await expect(
    page.getByRole('radio', { name: new RegExp(staff.displayName) })
  ).toBeChecked();
  await page
    .getByRole('button', { name: /^\d{1,2}:\d{2}\s(AM|PM)$/ })
    .last()
    .click();
  await expect(page.getByRole('heading', { name: 'Your details' })).toBeVisible(
    { timeout: STEP_TRANSITION_TIMEOUT }
  );
  await fillDetails(page, {
    firstName: 'Оксана',
    lastName: 'Коваль',
    email,
    phone: `204${stamp.slice(-7)}`,
  });
  await page.getByText('Add allergies or a note').click();
  await page.getByLabel('Allergies and health').fill(secret);
  await page.getByLabel('Note for the salon').fill('Parking out back?');
  await expectNoViolations(page, 'main');
  await page.getByRole('button', { name: 'Book appointment' }).click();
  await expect(page.getByRole('heading', { name: /booked/i })).toBeVisible({
    timeout: 30_000,
  });

  const client = await prisma.client.findFirstOrThrow({ where: { email } });
  made.push(client.id);
  expect(client.health).toBe(secret);

  // Neither the client's email nor the salon's says it.
  const confirmation = await waitForEmail({
    to: email,
    templateType: 'booking_confirmation',
  });
  expect(JSON.stringify(confirmation)).toContain('Parking out back?');
  expect(JSON.stringify(confirmation)).not.toContain('PPD');
  for (const to of [theirs, DEMO_OWNER_EMAIL])
    expect(JSON.stringify(await emailsTo({ to }))).not.toContain(secret);

  const api = `/api/businesses/${business.id}`;
  /** What the calendar and the client's card say of it to whoever is in. */
  const seen = async () => {
    const day = await page.request.get(`${api}/desk/day?date=${date}`);
    const card = await page.request.get(`${api}/clients/${client.id}`);
    expect([day.status(), card.status()]).toEqual([200, 200]);
    const { visits } = (await day.json()) as {
      visits: { client: { id: string }; health: string | null }[];
    };
    const { health, seesHealth } = await card.json();
    return {
      visit: visits.find(each => each.client.id === client.id)?.health,
      card: health,
      seesHealth,
      anywhere: ((await day.text()) + (await card.text())).includes(secret),
    };
  };

  await signIn(page, other);
  expect(await seen()).toEqual({
    visit: null,
    card: null,
    seesHealth: false,
    anywhere: false,
  });
  // Nor can they write over what they aren't shown.
  const { firstName, lastName, phone } = client;
  const details = { firstName, lastName, phone, email, notes: '' };
  const offers = { emailMarketing: false, smsMarketing: false };
  const write = (extra: object) =>
    page.request.patch(`${api}/clients/${client.id}`, {
      data: { ...details, ...offers, ...extra },
    });
  expect((await write({ health: '' })).status()).toBe(403);
  expect((await write({})).status()).toBe(200);

  await signIn(page, theirs);
  expect(await seen()).toEqual({
    visit: secret,
    card: secret,
    seesHealth: true,
    anywhere: true,
  });

  await signIn(page, DEMO_OWNER_EMAIL);
  expect((await seen()).visit).toBe(secret);
  await page.goto(
    `/dashboard/${business.slug}/appointments/calendar?date=${date}`
  );
  const panel = page.locator('[data-visit-panel]');
  await expect(async () => {
    if (!(await panel.isVisible()))
      await page.locator('[data-visit]').filter({ hasText: 'Оксана' }).click();
    await expect(panel).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  await expect(
    panel.getByRole('region', { name: 'Allergies and health' })
  ).toContainText(secret);
  await expectNoViolations(page, '[data-visit-panel]');

  // The same owner, on the front desk's shared tablet.
  await page.context().addCookies([
    {
      name: SHARED_DEVICE_COOKIE,
      value: '1',
      url: new URL(page.url()).origin,
    },
  ]);
  expect(await seen()).toEqual({
    visit: null,
    card: null,
    seesHealth: false,
    anywhere: false,
  });
});
