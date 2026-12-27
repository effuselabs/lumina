/** @jest-environment node */
import { asMock } from '@/__tests__/utils/prisma-mock-helpers';
import { prisma } from '@/lib/prisma';
import {
  clientImportSchema,
  importClients,
} from '@/lib/services/client-import';

/** Bringing a client list in (#248): who is added, who isn't, and why. */

jest.mock('@/lib/prisma', () => ({
  prisma: { client: { findMany: jest.fn(), createMany: jest.fn() } },
}));

const NOW = new Date('2026-12-27T16:00:00Z');
const bring = async (file: string, more: object = {}) => {
  const result = await importClients(
    'salon',
    clientImportSchema.parse({ file, confirm: true, ...more }),
    NOW
  );
  if (!result.ok) throw new Error(result.message);
  const { data = [] } =
    asMock(prisma.client.createMany).mock.calls.at(-1)?.[0] ?? {};
  return { ...result, data };
};

beforeEach(() => {
  jest.clearAllMocks();
  asMock(prisma.client.findMany).mockResolvedValue([]);
  asMock(prisma.client.createMany).mockImplementation(async ({ data }) => ({
    count: data.length,
  }));
});

it('knows other systems’ headings, and keeps a phone in one form', async () => {
  const { data, added, plan } = await bring(
    'Client ID,FIRST NAME,Last Name,Mobile Number,E-mail Address,Memo,Allergies\n' +
      '7,Ana,Lopez,(204) 555-0199,Ana@Example.com,Likes tea,PPD\n'
  );
  expect(added).toBe(1);
  expect(plan.columns.map(column => column.field)).toEqual([
    null,
    'firstName',
    'lastName',
    'phone',
    'email',
    'notes',
    'health',
  ]);
  expect(data).toEqual([
    expect.objectContaining({
      businessId: 'salon',
      firstName: 'Ana',
      lastName: 'Lopez',
      phone: '+12045550199',
      email: 'ana@example.com',
      notes: 'Likes tea',
      health: 'PPD',
      emailMarketing: false,
      emailConsentAt: null,
      emailReminders: true,
    }),
  ]);
});

it.each([
  ['Ana Maria Lopez', 'Ana', 'Maria Lopez'],
  ['Lopez, Ana', 'Ana', 'Lopez'],
  ['Cher', 'Cher', ''],
])('takes a whole name apart: %s', async (name, firstName, lastName) => {
  const { data } = await bring(`Name,Phone\n"${name}",2045550199\n`);
  expect(data[0]).toMatchObject({ firstName, lastName });
});

it('skips people already in the book, however their phone was typed, and says who', async () => {
  asMock(prisma.client.findMany).mockResolvedValue([
    {
      firstName: 'Ana',
      lastName: 'Lopez',
      phone: '(204) 555-0199',
      email: null,
    },
    {
      firstName: 'Ben',
      lastName: 'Ito',
      phone: null,
      email: 'ben@example.com',
    },
  ]);
  const { data, plan } = await bring(
    'First name,Last name,Phone,Email\n' +
      'Anna,Lopez,+1 204-555-0199,\n' +
      'Ben,Ito,,BEN@example.com\n' +
      'Ben,Ito,,\n' +
      ',,2045550111,\n' +
      'Cy,Park,2045550122,\n' +
      'Dee,Park,2045550122,\n'
  );
  expect(data.map((each: { firstName: string }) => each.firstName)).toEqual([
    'Cy',
  ]);
  expect(plan.skipped).toEqual({
    count: 5,
    first: [
      {
        line: 2,
        name: 'Anna Lopez',
        why: 'In your book already, as Ana Lopez',
      },
      { line: 3, name: 'Ben Ito', why: 'In your book already, as Ben Ito' },
      { line: 4, name: 'Ben Ito', why: 'In your book already, as Ben Ito' },
      { line: 5, name: 'No name', why: 'There’s no name' },
      { line: 7, name: 'Dee Park', why: 'Same details as line 6, Cy Park' },
    ],
  });
});

it('brings two people with one name in, when they can be told apart', async () => {
  const { added } = await bring(
    'Name,Phone\nAna Lopez,2045550111\nAna Lopez,2045550122\n'
  );
  expect(added).toBe(2);
});

it('brings someone in without the contact it can’t read, and says so', async () => {
  const { data, plan } = await bring(
    'Name,Phone,Email\nAna Lopez,ask mum,ana at example\n'
  );
  expect(data[0]).toMatchObject({ phone: null, email: null });
  expect(plan.trimmed.first).toEqual([
    {
      line: 2,
      name: 'Ana Lopez',
      why: 'the phone number “ask mum” can’t be read, and the email “ana at example” can’t be read',
    },
  ]);
});

describe('offers (#281)', () => {
  const offers = async (header: string, value: string) =>
    (await bring(`Name,Phone,${header}\nAna,2045550199,${value}\n`)).data[0];

  it('takes only a yes for a yes, with the day and where it came from', async () => {
    expect(await offers('Accepts marketing', 'Yes')).toMatchObject({
      emailMarketing: true,
      emailConsentAt: NOW,
      emailConsentFrom: 'IMPORT',
      smsMarketing: false,
    });
    for (const value of ['', 'No', 'unknown', 'unsubscribed'])
      expect(await offers('Accepts marketing', value)).toMatchObject({
        emailMarketing: false,
        emailConsentAt: null,
        emailConsentFrom: null,
      });
  });

  it('says how many agreed', async () => {
    const { plan } = await bring(
      'Name,Phone,SMS marketing\nAna,2045550199,yes\nBen,2045550188,\n'
    );
    expect(plan).toMatchObject({ adding: 2, agreed: 1 });
  });
});

it('uses the owner’s columns over its own guess, and saves nothing until told', async () => {
  const { plan, added } = await bring('Who,Number\nAna,2045550199\n', {
    columns: ['fullName', 'phone'],
    confirm: false,
  });
  expect(plan.examples).toEqual([
    { name: 'Ana', phone: '(204) 555-0199', email: null },
  ]);
  expect(added).toBeNull();
  expect(prisma.client.createMany).not.toHaveBeenCalled();
});

it('refuses a file with nothing under its headings, and one too long', async () => {
  const say = async (file: string) =>
    importClients('salon', clientImportSchema.parse({ file }), NOW);
  expect(await say('Name,Phone\n')).toMatchObject({ ok: false });
  expect(await say(`Name\n${'Ana\n'.repeat(10_001)}`)).toMatchObject({
    ok: false,
    message: expect.stringContaining('10,001 lines'),
  });
});
