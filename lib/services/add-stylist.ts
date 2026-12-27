import { prisma } from '@/lib/prisma';
import { staffAvailabilityForOpenHours } from '@/lib/services/business-hours';
import { splitName } from '@/lib/staff/split-name';
import { z } from 'zod';

/**
 * Putting a stylist on the calendar with a name alone (#276). They have no
 * account and need none: many never open the salon's software. Inviting them
 * later gives this same row its account, so nothing booked with them moves.
 */

export const newStylistSchema = z.strictObject({
  displayName: z.string().trim().min(1, 'A name is needed.').max(100),
  title: z.string().trim().max(100).optional(),
  /** Does everything on the menu, so they can be booked straight away. */
  everyService: z.boolean().default(true),
});

/** They start on the salon's own hours, like an owner who takes bookings. */
export async function addStylist(
  businessId: string,
  { displayName, title, everyService }: z.output<typeof newStylistSchema>
): Promise<{ id: string }> {
  return prisma.$transaction(async tx => {
    const stylist = await tx.staff.create({
      data: {
        businessId,
        ...splitName(displayName),
        displayName,
        title: title || null,
      },
      select: { id: true },
    });
    const [hours, services] = await Promise.all([
      tx.businessHours.findMany({ where: { businessId } }),
      everyService
        ? tx.service.findMany({
            where: { businessId, isActive: true },
            select: { id: true },
          })
        : [],
    ]);
    await tx.staffAvailability.createMany({
      data: staffAvailabilityForOpenHours(stylist.id, hours),
    });
    await tx.staffService.createMany({
      data: services.map(service => ({
        staffId: stylist.id,
        serviceId: service.id,
      })),
    });
    return stylist;
  });
}
