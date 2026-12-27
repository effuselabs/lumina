import type { Page } from '@playwright/test';
import { PrismaClient } from '@prisma/client';
import { expectNoViolations } from './support/axe';
import { E2E_CRON_SECRET } from './support/cron';
import { nextOpenDate, seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';
import { filesIn } from './support/zip';

/**
 * What a client may ask of a salon (#71): to be given what it knows about
 * them, and to be forgotten.
 */

const prisma = new PrismaClient();
// Two projects may load this in the same millisecond.
const STAMP = `${Date.now()}${Math.floor(10 + Math.random() * 90)}`;
const SECRET = `Hidden${STAMP}`;
const made: string[] = [];
test.afterAll(async () => {
  await prisma.sale.deleteMany({ where: { appointmentId: { in: made } } });
  await prisma.appointment.deleteMany({ where: { id: { in: made } } });
  await prisma.client.deleteMany({ where: { lastName: SECRET } });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

/** A client with a visit booked at the desk, and words in every field. */
async function clientWithVisit(page: Page) {
  const business = await seededBusiness();
  await signInAsOwner(page);
  const date = await nextOpenDate(business.id, 35);
  const link = await prisma.staffService.findFirstOrThrow({
    where: {
      staff: { businessId: business.id, isActive: true },
      service: { isActive: true, duration: { lte: 60 } },
    },
    select: { staffId: true, serviceId: true },
  });
  // A quarter hour of its own, so the two projects don't meet.
  const quarter = Number(STAMP.slice(-2)) % 24;
  const booked = await page.request.post(
    `/api/businesses/${business.id}/desk`,
    {
      data: {
        serviceIds: [link.serviceId],
        staffId: link.staffId,
        startTime: new Date(
          Date.parse(`${date}T17:00:00Z`) + quarter * 900_000
        ).toISOString(),
        anyTime: true,
        over: true,
        client: {
          firstName: 'Forget',
          lastName: SECRET,
          email: `${SECRET}@example.test`,
          phone: `204${STAMP.slice(-7)}`,
        },
        notes: `Visit note ${SECRET}`,
        health: `Allergy ${SECRET}`,
      },
    }
  );
  expect(booked.status(), await booked.text()).toBe(201);
  const { appointment, client } = (await booked.json()) as {
    appointment: { id: string };
    client: { id: string };
  };
  made.push(appointment.id);
  await prisma.appointment.update({
    where: { id: appointment.id },
    data: { internalNotes: `Staff note ${SECRET}` },
  });
  return { business, visitId: appointment.id, clientId: client.id };
}

/** Move a visit into last week, as if it had happened. */
async function happened(visitId: string) {
  const visit = await prisma.appointment.findUniqueOrThrow({
    where: { id: visitId },
  });
  const back = Math.ceil(
    (visit.startTime.getTime() - Date.now()) / 604_800_000 + 1
  );
  const earlier = (at: Date) => new Date(at.getTime() - back * 604_800_000);
  const times = {
    startTime: earlier(visit.startTime),
    endTime: earlier(visit.endTime),
  };
  await prisma.$transaction([
    prisma.appointmentPart.updateMany({
      where: { appointmentId: visitId },
      data: times,
    }),
    prisma.appointment.update({
      where: { id: visitId },
      data: { ...times, status: 'COMPLETED' },
    }),
  ]);
}

/** Every table and column of the database that still has these words. */
async function whereItSays(words: string): Promise<string[]> {
  const columns = await prisma.$queryRaw<{ t: string; c: string }[]>`
    SELECT table_name AS t, column_name AS c FROM information_schema.columns
    WHERE table_schema = 'public'
      AND data_type IN ('text', 'character varying', 'jsonb', 'json')`;
  const found: string[] = [];
  for (const { t, c } of columns) {
    const [{ n }] = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
      `SELECT count(*) AS n FROM "${t}" WHERE "${c}"::text ILIKE $1`,
      `%${words}%`
    );
    if (n > 0) found.push(`${t}.${c}`);
  }
  return found;
}

test('where a booking came from is forgotten after 90 days', async ({
  request,
}) => {
  const { id: businessId } = await seededBusiness();
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000);
  const from = {
    businessId,
    event: `test-${STAMP}`,
    ipAddress: '203.0.113.7',
    userAgent: 'A phone',
    sessionId: STAMP,
    eventData: { step: 1 },
  };
  await prisma.publicBookingAuditLog.createMany({
    data: [
      { ...from, createdAt: daysAgo(91) },
      { ...from, createdAt: daysAgo(89) },
    ],
  });
  try {
    const run = await request.post('/api/cron/reminders', {
      headers: { authorization: `Bearer ${E2E_CRON_SECRET}` },
    });
    expect(run.status()).toBe(200);
    const [old, recent] = await prisma.publicBookingAuditLog.findMany({
      where: { event: from.event },
      orderBy: { createdAt: 'asc' },
    });
    expect(old).toMatchObject({
      ipAddress: null,
      userAgent: null,
      sessionId: null,
      eventData: null,
    });
    expect(recent).toMatchObject({ ipAddress: '203.0.113.7' });
  } finally {
    await prisma.publicBookingAuditLog.deleteMany({
      where: { event: from.event },
    });
  }
});

test('a client gets a copy of their records, and is forgotten when they ask', async ({
  page,
}) => {
  const { business, visitId, clientId } = await clientWithVisit(page);
  const sheet = page.locator('[data-client-sheet]');
  await page.goto(`/dashboard/${business.slug}/clients?client=${clientId}`);
  await expect(sheet.getByText('Their records')).toBeVisible({
    timeout: 60_000,
  });
  await expectNoViolations(page, '[data-client-sheet]');

  // The copy has them and nobody else, staff's notes about them included.
  const download = page.waitForEvent('download');
  await sheet.getByRole('button', { name: 'Download a copy' }).click();
  const files = await filesIn(await download);
  const read = (name: string) => files.get(name) ?? '';
  expect(read('clients.csv').trim().split('\r\n')).toHaveLength(2);
  expect(read('clients.csv')).toContain(`Allergy ${SECRET}`);
  expect(read('visits.csv').trim().split('\r\n')).toHaveLength(2);
  expect(read('visits.csv')).toContain(`Staff note ${SECRET}`);
  expect([...files.keys()]).not.toContain('staff.csv');

  // Not while the salon is still expecting them.
  const ask = async () => {
    await sheet.getByRole('button', { name: 'Delete them' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText(`Delete Forget ${SECRET}?`);
    await expectNoViolations(page, '[role="alertdialog"]');
    await dialog.getByRole('button', { name: 'Delete Forget' }).click();
  };
  await ask();
  await expect(sheet.getByText('They have a visit to come')).toBeVisible();
  expect(await prisma.client.count({ where: { id: clientId } })).toBe(1);

  await happened(visitId);
  const before = await prisma.client.count({
    where: { businessId: business.id, lastName: { not: SECRET } },
  });
  await ask();
  await expect(sheet).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText(`Forget ${SECRET} is deleted`)).toBeVisible();

  // Asked again: the export test copies this salon to another for a moment.
  await expect.poll(() => whereItSays(SECRET), { timeout: 30_000 }).toEqual([]);
  expect(
    await prisma.appointment.findUniqueOrThrow({ where: { id: visitId } }),
    'the visit stays, with nobody’s name on it'
  ).toMatchObject({
    clientId: null,
    clientName: 'Deleted client',
    clientPhone: null,
    health: null,
    status: 'COMPLETED',
  });
  expect(
    await prisma.client.count({
      where: { businessId: business.id, lastName: { not: SECRET } },
    })
  ).toBeGreaterThanOrEqual(before);

  // Another salon's client is nobody here.
  const elsewhere = await prisma.business.create({
    data: {
      name: 'Elsewhere',
      slug: `elsewhere-${STAMP}`,
      clients: { create: { firstName: 'Not', lastName: 'Yours' } },
    },
    include: { clients: true },
  });
  try {
    const theirs = `/api/businesses/${business.id}/clients/${elsewhere.clients[0].id}`;
    expect((await page.request.delete(theirs)).status()).toBe(404);
    expect((await page.request.post(`${theirs}/export`)).status()).toBe(404);
    expect(
      await prisma.client.count({ where: { businessId: elsewhere.id } })
    ).toBe(1);
  } finally {
    await prisma.business.delete({ where: { id: elsewhere.id } });
  }
});
