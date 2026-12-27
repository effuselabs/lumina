import { createHash } from 'crypto';
import { z } from 'zod';
import type { ProcessedLogo } from '@/lib/branding/logo-image';
import { type LogoPlate, plateOf } from '@/lib/branding/logo-plate';
import { type BookingPresetId, bookingPresets } from '@/lib/design/tokens';
import { prisma } from '@/lib/prisma';
import { presetOf } from '@/lib/services/business-service';
import {
  DAY_NAMES,
  type WeeklyHours,
  businessHoursRows,
  fullWeekSchema,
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

export interface SalonSettings {
  id: string;
  name: string;
  timezone: string;
  /** Sunday first, as `BusinessHours.dayOfWeek` counts. */
  hours: Array<{
    dayOfWeek: number;
    isOpen: boolean;
    openTime: string;
    closeTime: string;
  }>;
  /** Weekdays (0 = Sunday) on which at least one active stylist works. */
  staffedDays: number[];
  onlineBooking: boolean;
  preset: BookingPresetId;
  showTakingsToStaff: boolean;
  logo: { url: string; plate: LogoPlate | null } | null;
  /** What clients are told, in the salon's words; empty where unwritten. */
  policies: Record<PolicyField, string>;
  /** How late a client can still change a visit online; null for never. */
  changeNoticeHours: number | null;
  /** Whether clients are emailed the day before a visit (#195). */
  sendReminderEmail: boolean;
}

/** The texts `writtenPolicies` puts on the booking page and in emails (#254). */
export type PolicyField =
  'cancellationPolicy' | 'noShowPolicy' | 'preparationInstructions';

/** A day that has never been set reads as 9 to 5, closed. */
const UNSET_DAY = { openTime: '09:00', closeTime: '17:00' };

export async function salonSettings(
  businessId: string
): Promise<SalonSettings | null> {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: {
      id: true,
      name: true,
      timezone: true,
      logo: true,
      bookingEnabled: true,
      onlineBooking: true,
      showTakingsToStaff: true,
      cancellationPolicy: true,
      noShowPolicy: true,
      preparationInstructions: true,
      businessHours: { orderBy: { dayOfWeek: 'asc' } },
      publicBookingConfig: {
        select: {
          isEnabled: true,
          brandPreset: true,
          changeNoticeHours: true,
          sendReminderEmail: true,
        },
      },
      logoImage: { select: { plate: true } },
    },
  });
  if (!business) return null;

  const staffed = await prisma.staffAvailability.findMany({
    where: { businessId, staff: { isActive: true } },
    distinct: ['dayOfWeek'],
    select: { dayOfWeek: true },
  });

  const rows = new Map(business.businessHours.map(row => [row.dayOfWeek, row]));
  return {
    id: business.id,
    name: business.name,
    timezone: business.timezone,
    hours: DAY_NAMES.map((_, dayOfWeek) => {
      const row = rows.get(dayOfWeek);
      return {
        dayOfWeek,
        isOpen: Boolean(row && !row.isClosed && row.openTime && row.closeTime),
        openTime: row?.openTime ?? UNSET_DAY.openTime,
        closeTime: row?.closeTime ?? UNSET_DAY.closeTime,
      };
    }),
    staffedDays: staffed.map(row => row.dayOfWeek).sort(),
    onlineBooking: Boolean(
      business.bookingEnabled &&
      business.onlineBooking &&
      business.publicBookingConfig?.isEnabled
    ),
    preset: presetOf(business.publicBookingConfig?.brandPreset ?? null),
    showTakingsToStaff: business.showTakingsToStaff,
    logo: business.logo
      ? { url: business.logo, plate: plateOf(business.logoImage?.plate) }
      : null,
    policies: {
      cancellationPolicy: business.cancellationPolicy ?? '',
      noShowPolicy: business.noShowPolicy ?? '',
      preparationInstructions: business.preparationInstructions ?? '',
    },
    changeNoticeHours: business.publicBookingConfig?.changeNoticeHours ?? null,
    // As reminders.ts reads it: on, until someone turns it off.
    sendReminderEmail: business.publicBookingConfig?.sendReminderEmail ?? true,
  };
}

/** As long as sign-up allows. Emptied, it is taken off the page. */
const policyText = z
  .string()
  .trim()
  .max(2000)
  .transform(text => text || null)
  .optional();

/** The switches, the colour and the texts, each optional; at least one. */
export const settingsPatchSchema = z
  .object({
    preset: z
      .enum(
        Object.keys(bookingPresets) as [BookingPresetId, ...BookingPresetId[]]
      )
      .optional(),
    onlineBooking: z.boolean().optional(),
    showTakingsToStaff: z.boolean().optional(),
    cancellationPolicy: policyText,
    noShowPolicy: policyText,
    preparationInstructions: policyText,
    changeNoticeHours: z.number().int().min(0).max(168).nullable().optional(),
    sendReminderEmail: z.boolean().optional(),
  })
  .strict()
  .refine(patch => Object.keys(patch).length > 0, {
    message: 'Say what to change',
  });

export type SettingsPatch = z.input<typeof settingsPatchSchema>;

export async function updateSettings(
  businessId: string,
  {
    preset,
    changeNoticeHours,
    sendReminderEmail,
    ...patch
  }: z.output<typeof settingsPatchSchema>
): Promise<void> {
  await prisma.$transaction(async tx => {
    if (Object.keys(patch).length > 0) {
      await tx.business.update({
        where: { id: businessId },
        data: {
          ...patch,
          // The master switch, which nothing else sets: turning online
          // booking on means it, whatever an old import left there.
          ...(patch.onlineBooking ? { bookingEnabled: true } : {}),
        },
      });
    }
    if (
      preset !== undefined ||
      changeNoticeHours !== undefined ||
      sendReminderEmail !== undefined ||
      patch.onlineBooking !== undefined
    ) {
      // `/book` reads the config row and the booking engine reads the
      // business; one switch keeps the two in step.
      await tx.publicBookingConfig.upsert({
        where: { businessId },
        create: {
          businessId,
          isEnabled: patch.onlineBooking ?? false,
          brandPreset: preset,
          changeNoticeHours,
          sendReminderEmail,
        },
        update: {
          isEnabled: patch.onlineBooking,
          brandPreset: preset,
          changeNoticeHours,
          sendReminderEmail,
        },
      });
    }
  });
}

/** A week as Settings sends it: all seven days, by name. */
export const hoursSchema = fullWeekSchema;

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
