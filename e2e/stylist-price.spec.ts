import { PrismaClient } from '@prisma/client';
import {
  STEP_TRANSITION_TIMEOUT,
  chooseService,
  fillDetails,
  firstTime,
  selectOpenDate,
} from './support/booking-page';
import {
  nextOpenDate,
  projectIndex,
  rosteredOn,
  seededBusiness,
} from './support/seeded-business';
import { expect, test } from './support/test';

/**
 * A stylist's own price (#222): the booking page says it before anything is
 * chosen, in the bar and on the ticket, and a price that changes while a
 * client is typing is said before they are booked, not after.
 */

const prisma = new PrismaClient();
const services: string[] = [];
test.afterAll(async () => {
  await prisma.appointment.deleteMany({
    where: { services: { some: { serviceId: { in: services } } } },
  });
  await prisma.service.deleteMany({ where: { id: { in: services } } });
  await prisma.$disconnect();
});

test('a stylist’s own price is what the client sees and what is booked', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const business = await seededBusiness();
  const date = await nextOpenDate(business.id, 12 + projectIndex());
  const [first, dearer] = await prisma.staff.findMany({
    where: {
      businessId: business.id,
      isActive: true,
      acceptsOnlineBookings: true,
      ...rosteredOn(date),
    },
    orderBy: { displayName: 'asc' },
    take: 2,
    select: { id: true, displayName: true },
  });
  const stamp = `${Date.now()}${projectIndex()}`;
  const service = await prisma.service.create({
    data: {
      businessId: business.id,
      name: `Own price ${stamp}`,
      category: 'Own price',
      price: 80,
      duration: 30,
      staff: {
        create: [
          { staffId: first.id },
          { staffId: dearer.id, customPrice: 110 },
        ],
      },
    },
    select: { id: true, name: true },
  });
  services.push(service.id);

  await page.goto(`/book/${business.id}`);
  await expect(
    page.getByRole('button', { name: `${service.name}, 30 min, From $80` })
  ).toBeVisible({ timeout: STEP_TRANSITION_TIMEOUT });
  await chooseService(page, service.name);
  const bar = page.locator('[data-summary-bar]');
  await expect(bar).toContainText('From $80');

  await selectOpenDate(page, date);
  // The pill, as a client taps it: the radio inside it is only for a reader.
  await page
    .locator('label')
    .filter({ hasText: `${dearer.displayName} $110` })
    .click();
  await expect(bar).toContainText('30 min, $110');
  await firstTime(page).click();
  await expect(bar).toContainText(`with ${dearer.displayName}, $110`);

  await fillDetails(page, {
    firstName: 'Own',
    lastName: 'Price',
    email: `own-price-${stamp}@example.test`,
    phone: `555${stamp.slice(-7)}`,
  });

  await prisma.staffService.updateMany({
    where: { serviceId: service.id, staffId: dearer.id },
    data: { customPrice: 120 },
  });
  const book = page.getByRole('button', { name: 'Book appointment' });
  await book.click();
  await expect(bar.getByRole('alert')).toHaveText(
    'The price is now $120. Book again if that works for you.',
    { timeout: STEP_TRANSITION_TIMEOUT }
  );
  await expect(bar).toContainText(`with ${dearer.displayName}, $120`);
  await book.click();
  await expect(
    page.getByRole('region', { name: /booked|see you/i })
  ).toContainText('$120', { timeout: STEP_TRANSITION_TIMEOUT });

  const { totalPrice } = await prisma.appointment.findFirstOrThrow({
    where: { services: { some: { serviceId: service.id } } },
    select: { totalPrice: true },
  });
  expect(Number(totalPrice)).toBe(120);
});
