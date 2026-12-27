import { PrismaClient } from '@prisma/client';
import { expectNoViolations } from './support/axe';
import { bookNow, salonMinutes } from './support/book-now';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * Taking payment (#267), as the desk does it: done, then paid with cash and
 * a card and a tip; found to be wrong, voided and taken again; then some of
 * it refunded. The money is read back from the database each time.
 */

const prisma = new PrismaClient();
const made: string[] = [];
test.afterAll(async () => {
  await prisma.sale.deleteMany({ where: { appointmentId: { in: made } } });
  await prisma.appointment.deleteMany({ where: { id: { in: made } } });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

const salesOf = (appointmentId: string) =>
  prisma.sale.findMany({
    where: { appointmentId },
    include: { transactions: true, voidedBy: true, lines: true },
    orderBy: { number: 'asc' },
  });

test('a visit is paid, put right, and partly refunded', async ({ page }) => {
  const business = await seededBusiness();
  test.skip(
    salonMinutes(business.timezone) >= 23 * 60,
    'Too late in the salon’s day to book a visit that ends today.'
  );
  await signInAsOwner(page);
  const name = `Pays ${Date.now()}`;
  const id = await bookNow(page, prisma, business.id, 'Paula', name);
  made.push(id);
  const visit = `/api/businesses/${business.id}/desk/appointments/${id}`;
  expect(
    (await page.request.patch(visit, { data: { action: 'finish' } })).ok()
  ).toBe(true);

  // Done but not paid: it waits on Today, and the sheet opens from there.
  await page.goto(`/dashboard/${business.slug}`);
  const row = page.locator('[data-next-visit]').filter({ hasText: name });
  const sheet = page.locator('[data-payment-sheet]');
  await expect(async () => {
    await row.getByRole('button', { name: /^Take payment/ }).click();
    await expect(sheet.locator('[data-total]')).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });

  // The demo salon is in US dollars, so cash isn't rounded: the coins are
  // pinned in __tests__/lib/sales/settle.test.ts.
  await sheet.locator('input[id^="price-"]').fill('62.03');
  await expect(sheet.locator('[data-total]')).toHaveText('$62.03');
  await sheet.getByLabel('Tip', { exact: true }).fill('10');
  await sheet.getByRole('button', { name: 'Split the payment' }).click();
  await sheet.getByLabel('Payment 1 amount').fill('40');
  await sheet.getByLabel('Payment 1 method').selectOption('CARD');
  await sheet.getByText('Cash', { exact: true }).last().click();
  await expect(sheet.getByText('The rest, $22.03, with')).toBeVisible();
  await sheet.getByLabel('How tip 1 was paid').selectOption('CARD');
  await expect(sheet.locator('[data-collect]')).toContainText('$50.00');
  await expectNoViolations(page, '[data-payment-sheet]');
  await sheet.getByRole('button', { name: 'Record $72.03' }).click();
  await expect(sheet).toBeHidden();

  const [first] = await salesOf(id);
  expect(Number(first.total)).toBe(62.03);
  expect(Number(first.cashRounding)).toBe(0);
  expect(
    first.transactions
      .map(each => `${each.type} ${each.paymentMethod} ${each.amount}`)
      .sort()
  ).toEqual(['PAYMENT CARD 40', 'PAYMENT CASH 22.03', 'TIP CARD 10']);

  // A paid visit can't be reopened under its sale.
  const reopened = await page.request.patch(visit, {
    data: { action: 'reopen' },
  });
  expect(reopened.status()).toBe(403);

  // From the calendar: it was the wrong amount, so void it and start again.
  await page.goto(`/dashboard/${business.slug}/appointments/calendar`);
  await expect(async () => {
    await page
      .getByRole('button', { name: new RegExp(name) })
      .first()
      .click();
    await page
      .getByRole('button', { name: 'See the sale' })
      .click({ timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  await expect(sheet).toContainText(`Sale ${first.number}`);
  await expect(sheet).toContainText('Tip for');
  await expectNoViolations(page, '[data-payment-sheet]');
  await sheet.getByRole('button', { name: 'Void this sale' }).click();
  await sheet.getByRole('button', { name: 'Void sale' }).click();
  await expect(sheet.getByRole('alert')).toHaveText('Say why, in a few words.');
  await sheet.getByLabel('Why').fill('Wrong price');
  await sheet.getByRole('button', { name: 'Void sale' }).click();
  await expect(sheet.locator('[data-total]')).toBeVisible();
  await expect(sheet).toContainText(/was voided by .+: Wrong price/);
  await sheet.locator('input[id^="price-"]').fill('50');
  await sheet.getByRole('button', { name: 'Record $50.00' }).click();
  await expect(sheet).toBeHidden();

  // Then $20 of it back.
  const [voided, second] = await salesOf(id);
  expect(voided.voidedBy).not.toBeNull();
  expect(voided.transactions.map(each => each.status)).toEqual([
    'CANCELLED',
    'CANCELLED',
    'CANCELLED',
  ]);
  expect(second.number).toBeGreaterThan(voided.number);
  await page
    .getByRole('button', { name: new RegExp(name) })
    .first()
    .click();
  await page.getByRole('button', { name: 'See the sale' }).click();
  await sheet.getByRole('button', { name: 'Refund' }).click();
  await sheet.getByLabel('Amount').fill('20');
  await sheet.getByLabel('Why').fill('Fringe too short');
  await sheet.getByRole('button', { name: 'Record refund' }).click();
  await expect(sheet).toContainText('−$20.00');
  await expect(
    sheet.getByRole('button', { name: 'Void this sale' })
  ).toHaveCount(0);
});

test('two people cannot take the same payment', async ({ page }) => {
  const business = await seededBusiness();
  test.skip(
    salonMinutes(business.timezone) >= 23 * 60,
    'Too late in the salon’s day to book a visit that ends today.'
  );
  await signInAsOwner(page);
  const id = await bookNow(
    page,
    prisma,
    business.id,
    'Twice',
    `Paid ${Date.now()}`
  );
  made.push(id);
  const visit = `/api/businesses/${business.id}/desk/appointments/${id}`;
  const { lines } = await (await page.request.get(`${visit}/sale`)).json();
  const total = lines[0].price;
  const pay = () =>
    page.request.post(`${visit}/sale`, {
      data: {
        lines: [{ serviceId: lines[0].serviceId, price: total }],
        payments: [{ method: 'CARD', amount: total }],
        tips: [],
        total,
      },
    });
  expect((await pay()).status(), 'not before it is done').toBe(400);
  await page.request.patch(visit, { data: { action: 'finish' } });
  const statuses = (await Promise.all([pay(), pay(), pay()])).map(response =>
    response.status()
  );
  expect(statuses.sort()).toEqual([201, 409, 409]);
  expect(await salesOf(id)).toHaveLength(1);
});
