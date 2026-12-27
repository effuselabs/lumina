import {
  IMPORT_FIELD_NAMES,
  type ImportField,
  guessColumns,
} from '@/lib/clients/import-columns';
import { displayPhone } from '@/lib/clients/client-lines';
import { CONSENT_WORDS } from '@/lib/clients/consent';
import { HEALTH_MAX } from '@/lib/clients/health';
import { readCsv } from '@/lib/csv';
import { prisma } from '@/lib/prisma';
import type { ConsentSource, Prisma } from '@prisma/client';
import { z } from 'zod';
import { ClientService } from './client-service';

/**
 * Bringing a client list in from another system (#248). Nothing is kept
 * between looking and confirming: the file is sent both times and planned the
 * same way, so what is added is what was shown, against the book as it is by
 * then.
 *
 * Someone already in the book is never changed. Their record is the salon's
 * newer word on them.
 */

const IMPORT_MAX_CLIENTS = 10_000;
/** Characters: about 10,000 clients with a paragraph of notes each. */
const FILE_MAX = 5_000_000;
/** As many lines as are worth reading on a screen; the count has the rest. */
const LISTED = 200;

export const clientImportSchema = z.object({
  file: z
    .string()
    .max(FILE_MAX, 'That file is over 5 MB. Split it, and bring in each part.'),
  /** What each column goes into, when the owner has put a guess right. */
  columns: z.array(z.enum(IMPORT_FIELD_NAMES).nullable()).max(200).optional(),
  /** Without it, only what would happen. */
  confirm: z.boolean().default(false),
});

/** A line of the file, and why it isn't coming in as it is. */
interface ImportRemark {
  line: number;
  name: string;
  why: string;
}

interface Remarks {
  count: number;
  first: ImportRemark[];
}

export interface ClientImportPlan {
  columns: { heading: string; example: string; field: ImportField | null }[];
  /** How many will be added, and the first of them as they will read. */
  adding: number;
  examples: { name: string; phone: string | null; email: string | null }[];
  /** How many of those the file says agreed to offers. */
  agreed: number;
  /** Coming in, without something that couldn't be read. */
  trimmed: Remarks;
  /** Not coming in. */
  skipped: Remarks;
}

type NewClient = Omit<Prisma.ClientCreateManyInput, 'businessId'>;

export type ClientImportResult =
  | { ok: false; message: string }
  | { ok: true; plan: ClientImportPlan; added: number | null };

const YES =
  /^(y|yes|true|1|x|✓|oui|on|subscribed|opted[ -]?in|opt[ -]?in|accepted|agreed)$/i;
const NO = /^(n|no|false|0|non|off|unsubscribed|opted[ -]?out|opt[ -]?out)$/i;

/** "2026-05-30", or an instant as Lumina writes it; 5/6/26 could be either. */
function dateIn(text: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(text)) return null;
  // Midday, so a day on its own is that day in every salon's time zone.
  const date = new Date(text.length === 10 ? `${text}T12:00:00Z` : text);
  return Number.isNaN(date.getTime()) || date > new Date() ? null : date;
}

const digitsOf = (phone: string) => phone.replace(/\D/g, '');
/** The same number however it was typed, as `client-details.ts` has it. */
const tailOf = (phone: string) => digitsOf(phone).slice(-10);

function nameFrom(get: (field: ImportField) => string) {
  let first = get('firstName');
  let last = get('lastName');
  if (!first && !last) {
    const full = get('fullName').replace(/\s+/g, ' ');
    const turned = /^([^,]+), ?(.+)$/.exec(full);
    const [head = '', ...rest] = full.split(' ');
    [first, last] = turned ? [turned[2], turned[1]] : [head, rest.join(' ')];
  }
  return first ? { first, last } : { first: last, last: '' };
}

const sourceIn = (text: string): ConsentSource =>
  (Object.keys(CONSENT_WORDS) as ConsentSource[]).find(
    source => CONSENT_WORDS[source] === text.toLowerCase()
  ) ?? 'IMPORT';

/** A yes needs a "yes" in the file: an empty box is no answer (#281). */
function consentFrom(answer: string, at: string, from: string, now: Date) {
  return YES.test(answer)
    ? { yes: true, at: dateIn(at) ?? now, from: sourceIn(from) }
    : { yes: false, at: null, from: null };
}

/** One line of the file as a client, and what of it had to be left behind. */
function clientFrom(get: (field: ImportField) => string, now: Date) {
  const left: string[] = [];
  const upTo = (text: string, max: number, what: string) => {
    if (text.length > max) left.push(`${what} is cut to ${max} characters`);
    return text.slice(0, max).trim() || null;
  };

  const { first, last } = nameFrom(get);
  const typedPhone = get('phone');
  const digits = digitsOf(typedPhone).length;
  const phoneReads = digits >= 7 && digits <= 15;
  if (typedPhone && !phoneReads)
    left.push(`the phone number “${typedPhone.slice(0, 40)}” can’t be read`);
  const typedEmail = get('email').toLowerCase();
  const emailReads =
    typedEmail.length <= 254 &&
    z.string().email().safeParse(typedEmail).success;
  if (typedEmail && !emailReads)
    left.push(`the email “${typedEmail.slice(0, 60)}” can’t be read`);

  const email = consentFrom(
    get('emailOffers'),
    get('emailOffersAt'),
    get('emailOffersFrom'),
    now
  );
  const text = consentFrom(
    get('textOffers'),
    get('textOffersAt'),
    get('textOffersFrom'),
    now
  );
  const since = dateIn(get('since'));
  const client: NewClient = {
    firstName: first.slice(0, 100),
    lastName: last.slice(0, 100),
    phone: phoneReads ? ClientService.normalizePhoneNumber(typedPhone) : null,
    email: emailReads ? typedEmail : null,
    notes: upTo(get('notes'), 2000, 'the note'),
    health: upTo(get('health'), HEALTH_MAX, 'the allergy and health note'),
    emailMarketing: email.yes,
    emailConsentAt: email.at,
    emailConsentFrom: email.from,
    smsMarketing: text.yes,
    smsConsentAt: text.at,
    smsConsentFrom: text.from,
    emailReminders: !NO.test(get('reminders')),
    address: upTo(get('address'), 200, 'the address'),
    city: upTo(get('city'), 100, 'the city'),
    state: upTo(get('state'), 100, 'the province'),
    zipCode: upTo(get('zipCode'), 20, 'the postal code'),
    ...(since && { createdAt: since }),
  };
  return { client, left };
}

const nameOf = (client: { firstName: string; lastName: string }) =>
  `${client.firstName} ${client.lastName}`.trim();

export async function importClients(
  businessId: string,
  { file, columns: chosen, confirm }: z.output<typeof clientImportSchema>,
  now: Date = new Date()
): Promise<ClientImportResult> {
  const [head, ...rows] = readCsv(file);
  if (!head || rows.length === 0) {
    return {
      ok: false,
      message:
        'There are no clients in that file. It needs a line of headings, then a line for each client.',
    };
  }
  if (rows.length > IMPORT_MAX_CLIENTS) {
    return {
      ok: false,
      message: `That file has ${rows.length.toLocaleString('en-US')} lines. Split it into parts of 10,000, and bring in each.`,
    };
  }
  const headings = head.cells.map(each => each.trim());
  const fields =
    chosen?.length === headings.length ? chosen : guessColumns(headings);

  const known = await prisma.client.findMany({
    where: { businessId },
    select: { firstName: true, lastName: true, phone: true, email: true },
  });
  // Who has each phone and email. A name counts only when it is all there is:
  // two people may share one.
  const phones = new Map<string, string>();
  const emails = new Map<string, string>();
  const names = new Map<string, string>();
  const remember = (
    who: Pick<NewClient, 'firstName' | 'lastName' | 'phone' | 'email'>,
    where: string
  ) => {
    if (who.phone) phones.set(tailOf(who.phone), where);
    if (who.email) emails.set(who.email.toLowerCase(), where);
    names.set(nameOf(who).toLowerCase(), where);
  };
  for (const each of known)
    remember(each, `In your book already, as ${nameOf(each)}`);

  const adding: NewClient[] = [];
  const trimmed: ImportRemark[] = [];
  const skipped: ImportRemark[] = [];
  for (const { line, cells } of rows) {
    // Two columns for one field: the first with something in it, except
    // notes, which are all kept.
    const get = (field: ImportField) => {
      const values = cells
        .filter((_, index) => fields[index] === field)
        .map(each => each.trim())
        .filter(Boolean);
      return field === 'notes' || field === 'health'
        ? values.join('\n')
        : (values[0] ?? '');
    };
    const { client, left } = clientFrom(get, now);
    const name = nameOf(client);
    if (!name) {
      skipped.push({ line, name: 'No name', why: 'There’s no name' });
      continue;
    }
    const { phone, email } = client;
    const taken =
      (phone && phones.get(tailOf(phone))) ||
      (email && emails.get(email)) ||
      (!phone && !email && names.get(name.toLowerCase()));
    if (taken) {
      skipped.push({ line, name, why: taken });
      continue;
    }
    remember(client, `Same details as line ${line}, ${name}`);
    adding.push(client);
    if (left.length) trimmed.push({ line, name, why: left.join(', and ') });
  }

  const added = confirm
    ? // Someone added since the check above is skipped, not an error.
      (
        await prisma.client.createMany({
          data: adding.map(client => ({ businessId, ...client })),
          skipDuplicates: true,
        })
      ).count
    : null;

  const remarks = (all: ImportRemark[]): Remarks => ({
    count: all.length,
    first: all.slice(0, LISTED),
  });
  return {
    ok: true,
    added,
    plan: {
      columns: headings.map((heading, index) => ({
        heading: heading.slice(0, 80) || `Column ${index + 1}`,
        example: (
          rows.find(({ cells }) => cells[index]?.trim())?.cells[index] ?? ''
        )
          .trim()
          .slice(0, 80),
        field: fields[index] ?? null,
      })),
      adding: adding.length,
      examples: adding.slice(0, 5).map(client => ({
        name: nameOf(client),
        phone: client.phone ? displayPhone(client.phone) : null,
        email: client.email ?? null,
      })),
      agreed: adding.filter(each => each.emailMarketing || each.smsMarketing)
        .length,
      trimmed: remarks(trimmed),
      skipped: remarks(skipped),
    },
  };
}
