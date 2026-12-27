import { z } from 'zod';

/**
 * Opening hours as onboarding sends them, and as availability reads them.
 *
 * Onboarding describes a week by day name (`monday: { isOpen, openTime,
 * closeTime }`); availability reads one `BusinessHours` row per weekday
 * number. The route stored only the first form, so a new salon's week read as
 * closed every day (#193). This is the one conversion between them.
 */

export const DAY_NUMBERS = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
} as const;

export type DayName = keyof typeof DAY_NUMBERS;
export const DAY_NAMES = Object.keys(DAY_NUMBERS) as DayName[];

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

const daySchema = z
  .object({
    isOpen: z.boolean(),
    openTime: z.string().optional(),
    closeTime: z.string().optional(),
  })
  .superRefine((day, context) => {
    if (!day.isOpen) return;
    if (!day.openTime || !HH_MM.test(day.openTime)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'An open day needs an opening time as HH:MM',
        path: ['openTime'],
      });
    }
    if (!day.closeTime || !HH_MM.test(day.closeTime)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'An open day needs a closing time as HH:MM',
        path: ['closeTime'],
      });
    }
    // Zero-padded HH:MM compares correctly as text.
    if (day.openTime && day.closeTime && day.openTime >= day.closeTime) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Choose a closing time after the opening time',
        path: ['closeTime'],
      });
    }
  });

export const weeklyHoursSchema = z.object(
  Object.fromEntries(DAY_NAMES.map(name => [name, daySchema.optional()])) as {
    [Name in DayName]: z.ZodOptional<typeof daySchema>;
  }
);

export type WeeklyHours = z.infer<typeof weeklyHoursSchema>;

/**
 * A week as Settings and the Staff screen send it: all seven days, by name,
 * so a day left out can't be mistaken for one closed on purpose.
 */
export const fullWeekSchema = weeklyHoursSchema.refine(
  week => DAY_NAMES.every(name => week[name] !== undefined),
  { message: 'Send all seven days' }
);

export interface BusinessHoursRow {
  businessId: string;
  dayOfWeek: number;
  openTime: string | null;
  closeTime: string | null;
  isClosed: boolean;
}

/** All seven days, Sunday first. A day the week leaves out is closed. */
export function businessHoursRows(
  businessId: string,
  week: WeeklyHours
): BusinessHoursRow[] {
  return DAY_NAMES.map(name => {
    const day = week[name];
    const open = Boolean(day?.isOpen);
    return {
      businessId,
      dayOfWeek: DAY_NUMBERS[name],
      openTime: open ? day!.openTime! : null,
      closeTime: open ? day!.closeTime! : null,
      isClosed: !open,
    };
  });
}

/**
 * A stylist who works whenever the salon is open: one availability row per
 * open day. This is how an owner who takes appointments becomes bookable at
 * the end of onboarding (#194).
 */
export function staffAvailabilityForOpenHours(
  staffId: string,
  hours: BusinessHoursRow[]
): Array<{
  staffId: string;
  businessId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}> {
  return hours.flatMap(day =>
    day.isClosed || !day.openTime || !day.closeTime
      ? []
      : [
          {
            staffId,
            businessId: day.businessId,
            dayOfWeek: day.dayOfWeek,
            startTime: day.openTime,
            endTime: day.closeTime,
          },
        ]
  );
}
