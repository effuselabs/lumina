import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import { z } from 'zod';

/**
 * The salon's menu (#164): every service, grouped by category the way a
 * price list at the desk is, with who does each. Scoped by a business id the
 * caller has already proved they belong to.
 */

export interface MenuService {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  /** In the salon's currency. */
  price: number;
  /** Minutes. */
  duration: number;
  /** On the menu at all; off means kept for history, offered nowhere. */
  isActive: boolean;
  /** Clients can book it on /book; the desk can always. */
  isOnline: boolean;
  staffIds: string[];
}

export interface MenuStylist {
  id: string;
  name: string;
  /** Takes online bookings: a new service goes to these at first (#194). */
  online: boolean;
}

export interface ServiceMenu {
  services: MenuService[];
  /** Who could be given a service: everyone still working here. */
  stylists: MenuStylist[];
}

const clean = (text: string) => InputSanitizer.sanitizeString(text);

export async function serviceMenu(businessId: string): Promise<ServiceMenu> {
  const [services, stylists] = await Promise.all([
    prisma.service.findMany({
      where: { businessId },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        description: true,
        category: true,
        price: true,
        duration: true,
        isActive: true,
        isOnline: true,
        staff: {
          where: { staff: { businessId } },
          select: { staffId: true },
        },
      },
    }),
    prisma.staff.findMany({
      where: { businessId, isActive: true },
      orderBy: { displayName: 'asc' },
      select: { id: true, displayName: true, acceptsOnlineBookings: true },
    }),
  ]);

  return {
    services: services.map(service => ({
      id: service.id,
      name: clean(service.name),
      description: service.description ? clean(service.description) : null,
      category: service.category ? clean(service.category) : null,
      price: Number(service.price),
      duration: service.duration,
      isActive: service.isActive,
      isOnline: service.isOnline,
      staffIds: service.staff.map(link => link.staffId),
    })),
    stylists: stylists.map(stylist => ({
      id: stylist.id,
      name: clean(stylist.displayName),
      online: stylist.acceptsOnlineBookings,
    })),
  };
}

export const serviceSchema = z.object({
  name: z.string().trim().min(1, 'Give the service a name').max(100),
  category: z
    .string()
    .trim()
    .max(60)
    .transform(text => text || null),
  description: z
    .string()
    .trim()
    .max(500)
    .transform(text => text || null),
  duration: z
    .number({ error: 'Say how many minutes it takes' })
    .int('Use whole minutes')
    .min(5, 'A service takes at least 5 minutes')
    .max(600, 'A service takes at most 10 hours')
    .refine(minutes => minutes % 5 === 0, 'Use steps of 5 minutes'),
  price: z
    .number({ error: 'Add a price' })
    .min(0, 'A price can’t be below zero')
    .max(100_000)
    .refine(
      price => Math.round(price * 100) === price * 100,
      'A price has at most two decimal places'
    ),
  isOnline: z.boolean(),
  isActive: z.boolean(),
  staffIds: z.array(z.string().min(1).max(40)).max(200),
});

export type ServiceInput = z.output<typeof serviceSchema>;

export type ServiceSaveResult =
  { ok: true; id: string } | { ok: false; field: 'staffIds'; message: string };

/**
 * Adds a service, or changes one when given its id (null when it isn't this
 * salon's). Who does it is replaced as a whole, keeping a stylist's own
 * price and length where they still do it.
 */
export async function saveService(
  businessId: string,
  input: ServiceInput,
  serviceId?: string
): Promise<ServiceSaveResult | null> {
  if (serviceId) {
    const owned = await prisma.service.findFirst({
      where: { id: serviceId, businessId },
      select: { id: true },
    });
    if (!owned) return null;
  }

  const staffIds = [...new Set(input.staffIds)];
  const theirs = staffIds.length
    ? await prisma.staff.count({
        where: { businessId, id: { in: staffIds } },
      })
    : 0;
  if (theirs !== staffIds.length) {
    return {
      ok: false,
      field: 'staffIds',
      message: 'Someone chosen no longer works here. Refresh and try again.',
    };
  }

  const { staffIds: _chosen, ...fields } = input;
  const id = await prisma.$transaction(async tx => {
    const service = serviceId
      ? await tx.service.update({
          where: { id: serviceId },
          data: fields,
          select: { id: true },
        })
      : await tx.service.create({
          data: { ...fields, businessId },
          select: { id: true },
        });
    await tx.staffService.deleteMany({
      where: { serviceId: service.id, staffId: { notIn: staffIds } },
    });
    await tx.staffService.createMany({
      data: staffIds.map(staffId => ({ staffId, serviceId: service.id })),
      skipDuplicates: true,
    });
    return service.id;
  });
  return { ok: true, id };
}
