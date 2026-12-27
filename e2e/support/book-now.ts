import type { Page } from '@playwright/test';
import type { PrismaClient } from '@prisma/client';

/** Minutes past midnight at the salon, now. */
export function salonMinutes(timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const part = (type: string) =>
    Number(parts.find(each => each.type === type)?.value ?? 0);
  return part('hour') * 60 + part('minute');
}

/**
 * Book a visit that starts this quarter hour, as the signed-in owner: at the
 * desk, outside hours if need be, for the first short service whose stylist
 * is free. Skip the test first when `salonMinutes` is past 23:00.
 */
export async function bookNow(
  page: Page,
  prisma: PrismaClient,
  businessId: string,
  firstName: string,
  lastName: string
): Promise<string> {
  const quarter = new Date(Math.floor(Date.now() / 900_000) * 900_000);
  const candidates = await prisma.staffService.findMany({
    where: {
      staff: { businessId, isActive: true },
      service: { isActive: true, duration: { lte: 45 } },
    },
    select: { staffId: true, serviceId: true },
    take: 20,
  });
  for (const { staffId, serviceId } of candidates) {
    const response = await page.request.post(
      `/api/businesses/${businessId}/desk`,
      {
        data: {
          serviceIds: [serviceId],
          staffId,
          startTime: quarter.toISOString(),
          anyTime: true,
          client: {
            firstName,
            lastName,
            phone: `204${String(Date.now()).slice(-7)}`,
          },
        },
      }
    );
    if (response.status() === 201) {
      return (await response.json()).appointment.id;
    }
  }
  throw new Error('No stylist is free this quarter hour.');
}
