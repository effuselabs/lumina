import { consentChange } from '@/lib/clients/consent';
import { HEALTH_MAX } from '@/lib/clients/health';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { ClientService } from './client-service';

/**
 * Adding a client to the book and changing their details (#164), from the
 * dashboard: staff typing what a client told them, so unlike a public
 * booking (`ClientService.findOrCreateForBooking`) what they type is saved.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform(text => text || null);

export const clientDetailsSchema = z.object({
  firstName: z.string().trim().min(1, 'Add their first name').max(100),
  lastName: z.string().trim().max(100),
  phone: optionalText(40).refine(
    phone => phone === null || phone.replace(/\D/g, '').length >= 7,
    'That phone number is too short'
  ),
  email: optionalText(254).refine(
    email => email === null || z.string().email().safeParse(email).success,
    'That email address is missing something'
  ),
  notes: optionalText(2000),
  /** Allergies and health (#283). Left out, it stays as it is. */
  health: optionalText(HEALTH_MAX).optional(),
  emailMarketing: z.boolean(),
  smsMarketing: z.boolean(),
});

export type ClientDetailsInput = z.input<typeof clientDetailsSchema>;
type ClientDetails = z.output<typeof clientDetailsSchema>;

export type ClientSaveResult =
  | { ok: true; id: string }
  /** Another of the salon's clients already has that phone or email. */
  | {
      ok: false;
      field: 'phone' | 'email';
      message: string;
      existingId: string | null;
    }
  | { ok: false; field: null; message: string; existingId: null };

const stored = ({
  emailMarketing: _email,
  smsMarketing: _sms,
  ...details
}: ClientDetails) => ({
  ...details,
  phone: details.phone
    ? ClientService.normalizePhoneNumber(details.phone)
    : null,
  email: details.email?.toLowerCase() ?? null,
});

/** Who else has this phone or email, before the database says no. */
async function clash(
  businessId: string,
  data: ReturnType<typeof stored>,
  self: string | null
): Promise<ClientSaveResult | null> {
  if (!data.phone && !data.email) return null;
  // Phones may be stored as typed, "(204) 555-0199", or as "+12045550199":
  // the same number either way, so it is compared by its last ten digits.
  const digits = data.phone?.replace(/\D/g, '') ?? '';
  const tail = digits.slice(-10);
  const samePhone = tail
    ? (
        await prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM clients
          WHERE "businessId" = ${businessId}
            AND right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10) = ${tail}
          LIMIT 3`
      ).map(row => row.id)
    : [];
  if (samePhone.length === 0 && !data.email) return null;
  const others = await prisma.client.findMany({
    where: {
      businessId,
      ...(self ? { id: { not: self } } : {}),
      OR: [
        ...(samePhone.length ? [{ id: { in: samePhone } }] : []),
        ...(data.email ? [{ email: data.email }] : []),
      ],
    },
    select: { id: true },
    take: 3,
  });
  const byPhone = others.find(other => samePhone.includes(other.id));
  const other = byPhone ?? others[0];
  if (!other) return null;
  return byPhone
    ? {
        ok: false,
        field: 'phone',
        message: 'Another client already has this phone number.',
        existingId: other.id,
      }
    : {
        ok: false,
        field: 'email',
        message: 'Another client already has this email address.',
        existingId: other.id,
      };
}

const raced: ClientSaveResult = {
  ok: false,
  field: null,
  message: 'Someone saved this phone or email for another client just now.',
  existingId: null,
};

const isUniqueClash = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

export async function createClient(
  businessId: string,
  details: ClientDetails
): Promise<ClientSaveResult> {
  const data = stored(details);
  const taken = await clash(businessId, data, null);
  if (taken) return taken;
  try {
    const client = await prisma.client.create({
      data: { businessId, ...data, ...consentChange(details, null, 'SALON') },
      select: { id: true },
    });
    return { ok: true, id: client.id };
  } catch (error) {
    if (isUniqueClash(error)) return raced;
    throw error;
  }
}

/** Null when the client isn't this salon's. */
export async function updateClient(
  businessId: string,
  clientId: string,
  details: ClientDetails
): Promise<ClientSaveResult | null> {
  const owned = await prisma.client.findFirst({
    where: { id: clientId, businessId },
    select: {
      firstName: true,
      lastName: true,
      emailMarketing: true,
      smsMarketing: true,
    },
  });
  if (!owned) return null;

  const data = stored(details);
  const taken = await clash(businessId, data, clientId);
  if (taken) return taken;
  try {
    // Their visits keep the name they were booked under (#273), so a name put
    // right here is put right on the ones that had it wrong too. A visit
    // booked for someone else on their number stays that person's.
    const was = `${owned.firstName} ${owned.lastName}`;
    await prisma.$transaction([
      prisma.client.update({
        where: { id: clientId },
        data: { ...data, ...consentChange(details, owned, 'SALON') },
      }),
      prisma.appointment.updateMany({
        where: {
          businessId,
          clientId,
          clientName: { in: [was, was.trim()] },
        },
        data: { clientName: `${data.firstName} ${data.lastName}`.trim() },
      }),
    ]);
    return { ok: true, id: clientId };
  } catch (error) {
    if (isUniqueClash(error)) return raced;
    throw error;
  }
}
