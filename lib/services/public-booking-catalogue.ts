import { InputSanitizer } from '@/lib/security/rate-limiter';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';

/**
 * The services a client can book on a salon's public page: active, offered
 * online, and performed by at least one active stylist who takes online
 * bookings. A service nobody can perform used to be listed anyway, and
 * choosing it led to a day with no times and no reason given.
 *
 * Shared by the booking page, which renders the list on the server, and the
 * public booking API (`app/api/public/booking/[businessId]/route.ts`).
 */
const bookableStaff = {
  staff: { isActive: true, acceptsOnlineBookings: true },
} satisfies Prisma.StaffServiceWhereInput;

export function bookableServicesWhere(
  businessId: string
): Prisma.ServiceWhereInput {
  return {
    businessId,
    isActive: true,
    isOnline: true,
    staff: { some: bookableStaff },
  };
}

export interface BookableService {
  id: string;
  name: string;
  description: string | null;
  /** Its heading on the page; "Services" for those without one. */
  category: string;
  price: number;
  /** Minutes. */
  duration: number;
  /** Who can do it, by the name the salon shows. */
  staff: { id: string; displayName: string }[];
}

export async function listBookableServices(
  businessId: string
): Promise<BookableService[]> {
  const services = await prisma.service.findMany({
    where: bookableServicesWhere(businessId),
    select: {
      id: true,
      name: true,
      description: true,
      category: true,
      price: true,
      duration: true,
      staff: {
        where: bookableStaff,
        select: { staff: { select: { id: true, displayName: true } } },
      },
    },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  });

  return services.map(service => ({
    id: service.id,
    name: InputSanitizer.sanitizeString(service.name),
    description: service.description
      ? InputSanitizer.sanitizeString(service.description)
      : null,
    category: service.category
      ? InputSanitizer.sanitizeString(service.category)
      : 'Services',
    price: Number(service.price),
    duration: service.duration,
    staff: service.staff.map(({ staff }) => ({
      id: staff.id,
      displayName: InputSanitizer.sanitizeString(staff.displayName),
    })),
  }));
}
