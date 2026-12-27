import { displayPhone } from '@/lib/clients/client-lines';
import { CONSENT_WORDS } from '@/lib/clients/consent';
import { IMPORT_FIELDS } from '@/lib/clients/import-columns';
import { writeCsv } from '@/lib/csv';
import { prisma } from '@/lib/prisma';
import { zip } from '@/lib/zip';
import type { ConsentSource } from '@prisma/client';

/**
 * Everything a salon has put into Lumina, as files a spreadsheet opens
 * (#287): for leaving, for moving to its own copy, or for its own records.
 * `clients.csv` has the headings `client-import.ts` looks for, so another
 * Lumina brings the clients back as they were.
 *
 * The whole record, health notes and what staff are paid included, so it is
 * for the owner alone.
 */

type Row = (string | number | null | undefined)[];

const yes = (value: boolean) => (value ? 'Yes' : 'No');
const amount = (value: { toString(): string } | null) =>
  value === null ? null : Number(value);
/** "NO_SHOW" → "No show". */
const words = (value: string | null) =>
  value && value[0] + value.slice(1).toLowerCase().replace(/_/g, ' ');
const from = (source: ConsentSource | null) => source && CONSENT_WORDS[source];

/** "2026-12-30" and "14:30", on the salon's clock. */
function clock(timezone: string) {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const read = (at: Date) => {
    const parts = Object.fromEntries(
      format.formatToParts(at).map(part => [part.type, part.value])
    );
    return {
      day: `${parts.year}-${parts.month}-${parts.day}`,
      time: `${parts.hour}:${parts.minute}`,
    };
  };
  return { day: (at: Date) => read(at).day, time: (at: Date) => read(at).time };
}

interface File {
  name: string;
  about: string;
  rows: Row[];
}

/**
 * Clients, their visits and what they bought: everyone's, or with a
 * `clientId`, that one's.
 */
async function peopleFiles(
  businessId: string,
  timezone: string,
  clientId?: string
): Promise<File[]> {
  const [clients, visits, sales] = await Promise.all([
    prisma.client.findMany({
      where: { businessId, id: clientId },
      orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
    }),
    prisma.appointment.findMany({
      where: { businessId, clientId },
      orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
      include: {
        client: { select: { firstName: true, lastName: true } },
        staff: { select: { displayName: true } },
        services: {
          orderBy: { serviceOrder: 'asc' },
          select: { serviceName: true },
        },
      },
    }),
    prisma.sale.findMany({
      where: { businessId, clientId },
      orderBy: { number: 'asc' },
      include: {
        client: { select: { firstName: true, lastName: true } },
        lines: {
          orderBy: { position: 'asc' },
          include: { staff: { select: { displayName: true } } },
        },
        transactions: {
          orderBy: { createdAt: 'asc' },
          include: { staff: { select: { displayName: true } } },
        },
      },
    }),
  ]);
  const { day, time } = clock(timezone);
  const nameOf = (client: { firstName: string; lastName: string } | null) =>
    client && `${client.firstName} ${client.lastName}`.trim();
  const saleNumber = new Map(
    sales.map(sale => [sale.appointmentId, sale.number])
  );

  return [
    {
      name: 'clients.csv',
      about: 'Name, contact details, notes, and what was agreed to',
      rows: [
        [
          IMPORT_FIELDS.firstName,
          IMPORT_FIELDS.lastName,
          IMPORT_FIELDS.phone,
          IMPORT_FIELDS.email,
          IMPORT_FIELDS.notes,
          IMPORT_FIELDS.health,
          IMPORT_FIELDS.emailOffers,
          IMPORT_FIELDS.emailOffersAt,
          IMPORT_FIELDS.emailOffersFrom,
          IMPORT_FIELDS.textOffers,
          IMPORT_FIELDS.textOffersAt,
          IMPORT_FIELDS.textOffersFrom,
          IMPORT_FIELDS.reminders,
          IMPORT_FIELDS.since,
          IMPORT_FIELDS.address,
          IMPORT_FIELDS.city,
          IMPORT_FIELDS.state,
          IMPORT_FIELDS.zipCode,
          'Client ID',
        ],
        ...clients.map((client): Row => [
          client.firstName,
          client.lastName,
          client.phone && displayPhone(client.phone),
          client.email,
          client.notes,
          client.health,
          yes(client.emailMarketing),
          client.emailConsentAt?.toISOString(),
          from(client.emailConsentFrom),
          yes(client.smsMarketing),
          client.smsConsentAt?.toISOString(),
          from(client.smsConsentFrom),
          yes(client.emailReminders),
          client.createdAt.toISOString(),
          client.address,
          client.city,
          client.state,
          client.zipCode,
          client.id,
        ]),
      ],
    },
    {
      name: 'visits.csv',
      about: 'Every visit, past and to come',
      rows: [
        [
          'Date',
          'Starts',
          'Ends',
          'Status',
          'Client',
          'Phone',
          'Email',
          'With',
          'Services',
          'Price',
          'Notes',
          'Staff notes',
          'Allergies and health',
          'Sale',
          'Client ID',
        ],
        ...visits.map((visit): Row => [
          day(visit.startTime),
          time(visit.startTime),
          time(visit.endTime),
          words(visit.status),
          // Who it was booked for, which may not be whose record it is (#273).
          visit.clientName ?? nameOf(visit.client),
          visit.clientPhone && displayPhone(visit.clientPhone),
          visit.clientEmail,
          visit.staff.displayName,
          visit.services.map(each => each.serviceName).join(', '),
          amount(visit.totalPrice),
          visit.notes,
          visit.internalNotes,
          visit.health,
          saleNumber.get(visit.id),
          visit.clientId,
        ]),
      ],
    },
    {
      name: 'sales.csv',
      about: 'Every sale: its total, its tax, and whether it was voided',
      rows: [
        [
          'Sale',
          'Date',
          'Time',
          'Client',
          'Before tax',
          'Tax',
          'Total',
          'Cash rounding',
          'Currency',
          'Voided',
          'Why it was voided',
          'Client ID',
        ],
        ...sales.map((sale): Row => [
          sale.number,
          day(sale.takenAt),
          time(sale.takenAt),
          nameOf(sale.client),
          amount(sale.subtotal),
          amount(sale.taxTotal),
          amount(sale.total),
          amount(sale.cashRounding),
          sale.currency,
          yes(sale.voidedAt !== null),
          sale.voidReason,
          sale.clientId,
        ]),
      ],
    },
    {
      name: 'sold.csv',
      about: 'What was on each sale, and who did it or sold it',
      rows: [
        ['Sale', 'Kind', 'Name', 'Quantity', 'Each', 'Amount', 'By'],
        ...sales.flatMap(sale =>
          sale.lines.map((line): Row => [
            sale.number,
            words(line.kind),
            line.name,
            line.quantity,
            amount(line.unitPrice),
            amount(line.amount),
            line.staff?.displayName,
          ])
        ),
      ],
    },
    {
      name: 'payments.csv',
      about: 'Payments, tips and refunds, and how each was made',
      rows: [
        ['Sale', 'Date', 'Time', 'Kind', 'Method', 'Amount', 'For', 'Status'],
        ...sales.flatMap(sale =>
          sale.transactions.map((each): Row => [
            sale.number,
            day(each.createdAt),
            time(each.createdAt),
            words(each.type),
            each.paymentMethod === 'BANK_TRANSFER'
              ? 'E-transfer'
              : words(each.paymentMethod),
            amount(each.amount),
            each.staff?.displayName,
            words(each.status),
          ])
        ),
      ],
    },
  ];
}

/** What the salon offers, and who works there. */
async function salonFiles(
  businessId: string,
  timezone: string
): Promise<File[]> {
  const [services, products, staff] = await Promise.all([
    prisma.service.findMany({
      where: { businessId },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      include: {
        staff: {
          select: { staff: { select: { displayName: true } } },
        },
      },
    }),
    prisma.product.findMany({
      where: { businessId },
      orderBy: { name: 'asc' },
    }),
    prisma.staff.findMany({
      where: { businessId },
      orderBy: { displayName: 'asc' },
      include: { user: { select: { email: true } } },
    }),
  ]);
  const { day } = clock(timezone);
  return [
    {
      name: 'services.csv',
      about: 'The menu, and who does what',
      rows: [
        [
          'Service',
          'Category',
          'Minutes',
          'Price',
          'Offered',
          'Booked online',
          'Description',
          'Done by',
        ],
        ...services.map((service): Row => [
          service.name,
          service.category,
          service.duration,
          amount(service.price),
          yes(service.isActive),
          yes(service.isOnline),
          service.description,
          service.staff.map(each => each.staff.displayName).join(', '),
        ]),
      ],
    },
    {
      name: 'products.csv',
      about: 'What the salon sells',
      rows: [
        ['Product', 'Category', 'Brand', 'SKU', 'Price', 'Cost', 'Offered'],
        ...products.map((product): Row => [
          product.name,
          product.category,
          product.brand,
          product.sku,
          amount(product.retailPrice),
          amount(product.costPrice),
          yes(product.isActive),
        ]),
      ],
    },
    {
      name: 'staff.csv',
      about: 'The team, past and present',
      rows: [
        [
          'First name',
          'Last name',
          'Shown as',
          'Title',
          'Email',
          'Works here',
          'Started',
          'Left',
          'Paid by',
          'Commission %',
          'Chair rental',
        ],
        ...staff.map((person): Row => [
          person.firstName,
          person.lastName,
          person.displayName,
          person.title,
          person.user?.email,
          yes(person.isActive),
          day(person.startDate),
          person.endDate && day(person.endDate),
          person.employmentType === 'HYBRID'
            ? 'Chair rental and commission'
            : words(person.employmentType),
          amount(person.commissionRate),
          amount(person.chairRentalAmount),
        ]),
      ],
    },
  ];
}

const salonOf = (businessId: string) =>
  prisma.business.findUniqueOrThrow({
    where: { id: businessId },
    select: { name: true, timezone: true, currency: true },
  });
type Salon = Awaited<ReturnType<typeof salonOf>>;

function packed(
  salon: Salon,
  title: string,
  files: File[],
  notes: string[]
): Buffer {
  const readme = [
    title,
    '',
    ...files.map(
      ({ name, about, rows }) =>
        `${name}: ${about} (${(rows.length - 1).toLocaleString('en-US')})`
    ),
    '',
    `Each file opens in a spreadsheet. Times are the salon’s own (${salon.timezone}); prices are in ${salon.currency}.`,
    ...notes,
    '',
  ].join('\r\n');
  return zip([
    { name: 'read me.txt', text: `\uFEFF${readme}` },
    ...files.map(({ name, rows }) => ({ name, text: writeCsv(rows) })),
  ]);
}

const today = (salon: Salon) => clock(salon.timezone).day(new Date());

export async function salonExport(businessId: string): Promise<Buffer> {
  const salon = await salonOf(businessId);
  const files = await Promise.all([
    peopleFiles(businessId, salon.timezone),
    salonFiles(businessId, salon.timezone),
  ]);
  return packed(
    salon,
    `${salon.name}, everything in Lumina as of ${today(salon)}`,
    files.flat(),
    [
      'To bring the clients into another copy of Lumina, choose clients.csv under Clients, Bring in a list.',
      'These files have clients’ phone numbers, notes and health details in them. Keep them somewhere safe, and delete them once you no longer need them.',
    ]
  );
}

/**
 * What the salon has on one client, for them to have (#71): staff's notes
 * about them too, which they may ask to see. Null when they aren't this
 * salon's.
 */
export async function clientExport(
  businessId: string,
  clientId: string
): Promise<Buffer | null> {
  const [salon, client] = await Promise.all([
    salonOf(businessId),
    prisma.client.findFirst({
      where: { id: clientId, businessId },
      select: { firstName: true, lastName: true },
    }),
  ]);
  if (!client) return null;
  const name = `${client.firstName} ${client.lastName}`.trim();
  return packed(
    salon,
    `What ${salon.name} has on ${name} in Lumina, as of ${today(salon)}`,
    await peopleFiles(businessId, salon.timezone, clientId),
    []
  );
}
