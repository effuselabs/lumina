import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { PrismaClient } from '@prisma/client';
import { displayPhone } from '../lib/clients/client-lines';
import { SHARED_DEVICE_COOKIE } from '../lib/device/shared-device';
import {
  clientImportSchema,
  importClients,
} from '../lib/services/client-import';
import { expectNoViolations } from './support/axe';
import { seededBusiness } from './support/seeded-business';
import { signInAsOwner } from './support/sign-in';
import { expect, test } from './support/test';

/**
 * A client list in (#248), and the whole salon out (#287): what comes out of
 * one Lumina goes into another unchanged.
 */

const prisma = new PrismaClient();
// Two projects may load this in the same millisecond.
const STAMP = `${Date.now()}${Math.floor(10 + Math.random() * 90)}`;
const mine = `Listed${STAMP}`;
test.afterAll(async () => {
  await prisma.client.deleteMany({ where: { lastName: mine } });
  await prisma.business.deleteMany({ where: { slug: `moved-to-${STAMP}` } });
  await prisma.$disconnect();
});
test.describe.configure({ timeout: 120_000 });

test('an owner brings a list in, after seeing who comes and who doesn’t', async ({
  page,
}) => {
  const business = await seededBusiness();
  const digits = STAMP.slice(-7);
  const known = await prisma.client.create({
    data: {
      businessId: business.id,
      firstName: 'Known',
      lastName: mine,
      phone: `(431) ${digits.slice(0, 3)}-${digits.slice(3)}`,
      notes: 'As the salon has it',
    },
  });
  await signInAsOwner(page);
  await page.goto(`/dashboard/${business.slug}/clients`);
  await page.getByRole('link', { name: 'Bring in a list' }).click();
  await expect(
    page.getByRole('heading', { name: 'Bring in a client list' })
  ).toBeVisible({ timeout: 30_000 });
  await expectNoViolations(page, 'main');

  // From Excel on Windows: semicolons, and an ë that isn't UTF-8.
  const file = [
    'First Name;Surname;Mobile;Email;Told us;Accepts Marketing',
    `Zoë;${mine};;zoe-${STAMP}@example.test;Allergic to PPD;yes`,
    `Known;${mine};431${digits};;Something newer;yes`,
    `Bad;${mine};n/a;;;`,
    ';;;;Nobody;',
  ].join('\r\n');
  await page.getByLabel('Client list, as a CSV file').setInputFiles({
    name: 'clients.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(file, 'latin1'),
  });
  await expect(
    page.getByRole('heading', { name: '2 clients will be added' })
  ).toBeFocused({ timeout: 30_000 });
  await expect(page.getByText('1 client said yes to offers.')).toBeVisible();
  const section = (name: RegExp) => page.getByRole('region', { name });
  await expect(section(/^Skipped/)).toContainText(
    `In your book already, as Known ${mine}`
  );
  await expect(section(/^Skipped/)).toContainText('There’s no name');
  await expect(section(/^Coming in without/)).toContainText(
    'the phone number “n/a” can’t be read'
  );
  // A heading Lumina doesn't know, put right by the owner.
  await page.getByLabel('Told us').selectOption('Allergies and health');
  await expect(
    page.getByRole('button', { name: 'Add 2 clients' })
  ).toBeEnabled();
  await expectNoViolations(page, 'main');
  expect(
    await prisma.client.count({ where: { lastName: mine } }),
    'nothing is saved before it is confirmed'
  ).toBe(1);

  await page.getByRole('button', { name: 'Add 2 clients' }).click();
  await expect(
    page.getByRole('heading', { name: '2 clients added' })
  ).toBeFocused({ timeout: 30_000 });
  const zoe = await prisma.client.findFirstOrThrow({
    where: { lastName: mine, firstName: 'Zoë' },
  });
  expect(zoe).toMatchObject({
    businessId: business.id,
    health: 'Allergic to PPD',
    emailMarketing: true,
    emailConsentFrom: 'IMPORT',
  });
  expect(
    await prisma.client.findUniqueOrThrow({ where: { id: known.id } }),
    'someone already in the book is left alone'
  ).toMatchObject({ notes: 'As the salon has it', emailMarketing: false });
});

test('everything comes out, and the clients go into another salon unchanged', async ({
  page,
}) => {
  const business = await seededBusiness();
  await prisma.client.create({
    data: {
      businessId: business.id,
      firstName: '=Formula("x")',
      lastName: mine,
      email: `formula-${STAMP}@example.test`,
      notes: '+ likes "tea",\nand quiet',
      health: '- latex; PPD > 0.5%',
      emailMarketing: true,
      emailConsentAt: new Date('2026-05-04T03:02:01.123Z'),
      emailConsentFrom: 'ONLINE_BOOKING',
      emailReminders: false,
      city: 'Winnipeg',
    },
  });
  await signInAsOwner(page);
  await page.goto(`/dashboard/${business.slug}/settings`);
  const button = page.getByRole('button', { name: 'Download everything' });
  const download = page.waitForEvent('download');
  await expect(async () => {
    await button.click();
    await expect(page.getByRole('button', { name: 'Gathering…' })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 30_000 });
  const saved = await download;
  expect(saved.suggestedFilename()).toMatch(/\.zip$/);

  const folder = mkdtempSync(join(tmpdir(), 'lumina-'));
  try {
    await saved.saveAs(join(folder, 'all.zip'));
    execFileSync('unzip', ['-q', join(folder, 'all.zip'), '-d', folder]);
    const read = (name: string) => readFileSync(join(folder, name), 'utf8');
    for (const name of ['visits', 'sales', 'sold', 'payments', 'services'])
      expect(read(`${name}.csv`).split('\r\n').length, name).toBeGreaterThan(5);
    expect(read('staff.csv')).toContain('Emma Chen');

    const elsewhere = await prisma.business.create({
      data: { name: 'Moved to', slug: `moved-to-${STAMP}` },
    });
    const result = await importClients(
      elsewhere.id,
      clientImportSchema.parse({ file: read('clients.csv'), confirm: true })
    );
    expect(result).toMatchObject({
      ok: true,
      plan: { trimmed: { count: 0 }, skipped: { count: 0 } },
    });

    // Compared from the file's own moment: other tests add clients meanwhile.
    const book = async (businessId: string) => {
      const clients = await prisma.client.findMany({ where: { businessId } });
      return new Map(
        clients.map(
          ({
            id: _,
            businessId: __,
            updatedAt: ___,
            preferredStaff,
            ...rest
          }) => {
            void preferredStaff;
            const phone = rest.phone && displayPhone(rest.phone);
            return [
              `${rest.firstName} ${rest.lastName} ${phone} ${rest.email}`,
              { ...rest, phone },
            ] as const;
          }
        )
      );
    };
    const [before, after] = await Promise.all([
      book(business.id),
      book(elsewhere.id),
    ]);
    expect(after.size).toBeGreaterThan(20);
    for (const [who, client] of after) expect(client).toEqual(before.get(who));
    expect([...after.values()]).toContainEqual(
      expect.objectContaining({
        firstName: '=Formula("x")',
        health: '- latex; PPD > 0.5%',
        emailReminders: false,
      })
    );
  } finally {
    rmSync(folder, { recursive: true });
  }

  // Not from the front desk's shared tablet.
  await page.context().addCookies([
    {
      name: SHARED_DEVICE_COOKIE,
      value: '1',
      url: new URL(page.url()).origin,
    },
  ]);
  const refused = await page.request.post(
    `/api/businesses/${business.id}/export`
  );
  expect(refused.status()).toBe(403);
  await page.goto(`/dashboard/${business.slug}/clients/import`);
  await expect(page).toHaveURL(new RegExp(`/${business.slug}/clients$`));
});
