import { prisma } from '@/lib/prisma';
import {
  DAY_NAMES,
  DAY_NUMBERS,
  type WeeklyHours,
  fullWeekSchema,
} from '@/lib/services/business-hours';

/**
 * A stylist's own week (#232): the `StaffAvailability` rows that
 * availability, the calendar and `/book` already read, one window a day.
 * Until now they were written once, at onboarding or by the seed, and
 * nothing could change them, so a day the salon opened later stayed empty.
 *
 * Only the standing week is edited here: rows with an effective or expiry
 * date belong to schedules nothing in the app writes yet, and are left be.
 */

/** A stylist's week as the Staff screen sends it: all seven days, by name. */
export const staffWeekSchema = fullWeekSchema;

const STANDING = {
  isRecurring: true,
  effectiveDate: null,
  expiryDate: null,
} as const;

/** The stylist's standing week. A day with more than one window shows its span. */
export async function staffWeek(
  businessId: string,
  staffId: string
): Promise<WeeklyHours> {
  const rows = await prisma.staffAvailability.findMany({
    where: { businessId, staffId, ...STANDING },
    select: { dayOfWeek: true, startTime: true, endTime: true },
  });
  return Object.fromEntries(
    DAY_NAMES.map(name => {
      const windows = rows.filter(row => row.dayOfWeek === DAY_NUMBERS[name]);
      if (windows.length === 0) return [name, { isOpen: false }];
      // Zero-padded HH:MM sorts as text.
      const starts = windows.map(row => row.startTime).sort();
      const ends = windows.map(row => row.endTime).sort();
      return [
        name,
        { isOpen: true, openTime: starts[0], closeTime: ends.at(-1) },
      ];
    })
  ) as WeeklyHours;
}

/**
 * Replaces the stylist's standing week. False when the stylist isn't this
 * salon's, so a guessed id from another salon changes nothing.
 */
export async function saveStaffWeek(
  businessId: string,
  staffId: string,
  week: WeeklyHours
): Promise<boolean> {
  const stylist = await prisma.staff.findFirst({
    where: { id: staffId, businessId },
    select: { id: true },
  });
  if (!stylist) return false;

  const rows = DAY_NAMES.flatMap(name => {
    const day = week[name];
    return day?.isOpen && day.openTime && day.closeTime
      ? [
          {
            staffId,
            businessId,
            dayOfWeek: DAY_NUMBERS[name],
            startTime: day.openTime,
            endTime: day.closeTime,
            isRecurring: true,
          },
        ]
      : [];
  });
  await prisma.$transaction([
    prisma.staffAvailability.deleteMany({
      where: { businessId, staffId, ...STANDING },
    }),
    prisma.staffAvailability.createMany({ data: rows }),
  ]);
  return true;
}
