import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { expectNoViolations } from './support/axe';
import { E2E_CRON_SECRET } from './support/cron';
import { emailsTo, waitForEmail } from './support/outbox';
import { expect, test } from './support/test';

/**
 * A client is reminded the day before (#195), once, with links that open what
 * they say (#255), and stops the next one with no account (#282). The visits
 * are written straight to the database, because the day before one booked
 * here is a day away.
 */

const prisma = new PrismaClient();
const HOUR = 60 * 60 * 1000;

/** A zone where it is about noon, whenever this runs: reminders keep hours. */
function whereItIsNoon() {
  const ahead = 12 - new Date().getUTCHours();
  if (ahead === 0) return 'Etc/GMT';
  // These zones are named backwards: Etc/GMT-3 is three hours ahead.
  return `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;
}

let salonId = '';
test.afterEach(async () => {
  await prisma.business.deleteMany({ where: { id: salonId } });
});
test.afterAll(() => prisma.$disconnect());

/** The path in the first link after some words, as the email's text has it. */
const linkAfter = (text: string, words: string) =>
  text.slice(text.indexOf(words)).match(/https?:\/\/[^/\s]+(\/\S+)/)?.[1] ?? '';

test('reminds a client once, and stops when they say so', async ({
  page,
  request,
}) => {
  test.setTimeout(90_000);
  const stamp = randomUUID().slice(0, 8);
  const email = `remind-${stamp}@example.test`;
  const salon = await prisma.business.create({
    data: {
      name: `Reminder Salon ${stamp}`,
      slug: `reminder-${stamp}`,
      timezone: whereItIsNoon(),
      publicBookingConfig: { create: { changeNoticeHours: 2 } },
      staff: {
        create: { firstName: 'Rae', lastName: 'Lee', displayName: 'Rae' },
      },
      clients: {
        create: {
          firstName: 'Remy',
          lastName: 'Client',
          email,
          emailMarketing: true,
        },
      },
    },
    include: { staff: true, clients: true },
  });
  salonId = salon.id;
  const [stylist] = salon.staff;
  const [client] = salon.clients;
  const visitIn = (hours: number) => {
    const startTime = new Date(Date.now() + hours * HOUR);
    const endTime = new Date(startTime.getTime() + HOUR);
    return prisma.appointment.create({
      data: {
        businessId: salon.id,
        staffId: stylist.id,
        clientId: client.id,
        startTime,
        endTime,
        totalDuration: 60,
        totalPrice: 50,
        createdAt: new Date(Date.now() - 72 * HOUR),
        parts: { create: { staffId: stylist.id, startTime, endTime } },
      },
    });
  };
  const visit = await visitIn(20);

  const run = (secret: string) =>
    request.post('/api/cron/reminders', {
      headers: { authorization: `Bearer ${secret}` },
    });
  expect((await run('a-guess')).status()).toBe(401);
  expect((await run(E2E_CRON_SECRET)).ok()).toBe(true);
  const reminder = await waitForEmail({
    to: email,
    templateType: 'appointment_reminder',
  });
  expect(reminder.subject).toContain(salon.name);

  // Asked again, it has already gone.
  expect((await run(E2E_CRON_SECRET)).ok()).toBe(true);
  const reminders = {
    to: email,
    templateType: 'appointment_reminder',
  } as const;
  expect(await emailsTo(reminders)).toHaveLength(1);

  // The visit's own page.
  const visitPath = linkAfter(reminder.text, '');
  expect(visitPath).toContain(visit.id);
  await page.goto(visitPath);
  await expect(
    page.getByRole('heading', { name: 'You’re booked' })
  ).toBeVisible();

  // Their choices, with no sign-in. Opening the page changes nothing.
  await page.goto(linkAfter(reminder.text, 'Stop these reminders'));
  await expect(page).toHaveTitle(/Your emails/);
  const box = page.getByRole('checkbox', { name: /^Reminders/ });
  const offers = page.getByRole('checkbox', { name: /^News and offers/ });
  await expect(box).toBeChecked();
  await expect(offers).toBeChecked();
  await expect(page.locator('main')).toContainText('r•••@example.test');
  await expectNoViolations(page, 'main');

  // A tap before hydration ticks the box and saves nothing, so go by the word.
  await expect(async () => {
    if (!(await box.isChecked())) await page.reload();
    await box.uncheck();
    await expect(page.getByRole('status')).toHaveText('Saved', {
      timeout: 3_000,
    });
  }).toPass({ timeout: 30_000 });
  await offers.uncheck();
  await expect
    .poll(() =>
      prisma.client.findUniqueOrThrow({
        where: { id: client.id },
        select: { emailReminders: true, emailMarketing: true },
      })
    )
    .toEqual({ emailReminders: false, emailMarketing: false });
  await page.reload();
  await expect(box).not.toBeChecked();

  // The next visit goes without one.
  const next = await visitIn(22);
  expect((await run(E2E_CRON_SECRET)).ok()).toBe(true);
  expect(await emailsTo(reminders)).toHaveLength(1);
  expect(
    await prisma.appointment.findUniqueOrThrow({
      where: { id: next.id },
      select: { reminderSentAt: true },
    })
  ).toEqual({ reminderSentAt: null });

  // A mail app's own button is one POST, to where the email's header says.
  await prisma.client.update({
    where: { id: client.id },
    data: { emailReminders: true },
  });
  const header = reminder.headers['List-Unsubscribe'];
  const oneClick = new URL(header.slice(1, -1)).pathname;
  expect(
    (
      await request.post(oneClick, {
        form: { 'List-Unsubscribe': 'One-Click' },
      })
    ).ok()
  ).toBe(true);
  expect(
    (await prisma.client.findUniqueOrThrow({ where: { id: client.id } }))
      .emailReminders
  ).toBe(false);
});

test('a link we didn’t send opens nobody’s choices', async ({ page }) => {
  const response = await page.goto('/booking/emails/someone.not-signed');
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('heading', {
      name: 'This link doesn’t open your email choices',
    })
  ).toBeVisible();
});
