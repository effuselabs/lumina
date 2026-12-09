import { createHash } from 'crypto';
import { z } from 'zod';
import type { ProcessedLogo } from '@/lib/branding/logo-image';
import type { LogoPlate } from '@/lib/branding/logo-plate';
import { type BookingPresetId, bookingPresets } from '@/lib/design/tokens';
import { prisma } from '@/lib/prisma';
import {
  type WeeklyHours,
  businessHoursRows,
  weeklyHoursSchema,
} from '@/lib/services/business-hours';

/**
 * Settings (#162): what an owner changes about their salon, read and written
 * where the rest of Lumina reads it. Hours are the `BusinessHours` rows that
 * availability, the calendar and `/book` all read; the booking page's colour
 * is `PublicBookingConfig.brandPreset`; the logo is stored here and served at
 * `/book/[businessId]/logo`.
 *
 * Every function takes a business id the caller has already proved the
 * signed-in person belongs to.
 */

const DAY_NAMES = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

/** The switches and the colour, each optional; at least one. */
export const settingsPatchSchema = z
  .object({
    preset: z
      .enum(
        Object.keys(bookingPresets) as [BookingPresetId, ...BookingPresetId[]]
      )
      .optional(),
    onlineBooking: z.boolean().optional(),
    showTakingsToStaff: z.boolean().optional(),
  })
  .strict()
  .refine(patch => Object.keys(patch).length > 0, {
    message: 'Say what to change',
  });

export type SettingsPatch = z.infer<typeof settingsPatchSchema>;

export async function updateSettings(
  businessId: string,
  patch: SettingsPatch
): Promise<void> {
  await prisma.$transaction(async tx => {
    if (
      patch.showTakingsToStaff !== undefined ||
      patch.onlineBooking !== undefined
    ) {
      await tx.business.update({
        where: { id: businessId },
        data: {
          showTakingsToStaff: patch.showTakingsToStaff,
          onlineBooking: patch.onlineBooking,
          // The master switch, which nothing else sets: turning online
          // booking on means it, whatever an old import left there.
          ...(patch.onlineBooking ? { bookingEnabled: true } : {}),
        },
      });
    }
    if (patch.preset !== undefined || patch.onlineBooking !== undefined) {
      // `/book` reads the config row and the booking engine reads the
      // business; one switch keeps the two in step.
      await tx.publicBookingConfig.upsert({
        where: { businessId },
        create: {
          businessId,
          isEnabled: patch.onlineBooking ?? false,
          brandPreset: patch.preset,
        },
        update: { isEnabled: patch.onlineBooking, brandPreset: patch.preset },
      });
    }
  });
}

/** A week as Settings sends it: all seven days, by name. */
export const hoursSchema = weeklyHoursSchema.refine(
  week => DAY_NAMES.every(name => week[name] !== undefined),
  { message: 'Send all seven days' }
);

/** Replaces the salon's week, all seven rows at once. */
export async function saveHours(
  businessId: string,
  week: WeeklyHours
): Promise<void> {
  const rows = businessHoursRows(businessId, week);
  await prisma.$transaction(
    rows.map(row =>
      prisma.businessHours.upsert({
        where: {
          businessId_dayOfWeek: { businessId, dayOfWeek: row.dayOfWeek },
        },
        create: row,
        update: {
          openTime: row.openTime,
          closeTime: row.closeTime,
          isClosed: row.isClosed,
        },
      })
    )
  );
}

/** Where a stored logo is served. The version changes with the pixels. */
function logoUrl(businessId: string, png: Buffer): string {
  const version = createHash('sha256').update(png).digest('hex').slice(0, 12);
  return `/book/${businessId}/logo?v=${version}`;
}

export async function saveLogo(
  businessId: string,
  logo: ProcessedLogo
): Promise<{ url: string; plate: LogoPlate | null }> {
  const url = logoUrl(businessId, logo.png);
  const data = {
    png: logo.png,
    width: logo.width,
    height: logo.height,
    plate: logo.plate,
  };
  await prisma.$transaction([
    prisma.businessLogo.upsert({
      where: { businessId },
      create: { businessId, ...data },
      update: data,
    }),
    prisma.business.update({
      where: { id: businessId },
      data: { logo: url },
    }),
  ]);
  return { url, plate: logo.plate };
}

export async function removeLogo(businessId: string): Promise<void> {
  await prisma.$transaction([
    prisma.businessLogo.deleteMany({ where: { businessId } }),
    prisma.business.update({
      where: { id: businessId },
      data: { logo: null },
    }),
  ]);
}

/** The stored image, for the public route that serves it. */
export async function storedLogo(
  businessId: string
): Promise<{ png: Buffer; updatedAt: Date } | null> {
  return prisma.businessLogo.findUnique({
    where: { businessId },
    select: { png: true, updatedAt: true },
  });
}
