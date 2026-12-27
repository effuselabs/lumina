import { z } from 'zod';

/**
 * What the public booking API may tell an anonymous visitor (#151).
 *
 * Every success response under `app/api/public/` is parsed through
 * one of these before it is sent. Parsing strips any key a schema does not
 * name, so a field added to a query or a service result reaches a stranger
 * only when someone adds it here, in a diff a reviewer sees.
 * `__tests__/security/public-booking-responses.test.ts` pins each schema's
 * keys for the same reason.
 *
 * Left out on purpose: staff last names (the salon chooses a display name),
 * and timing and cache diagnostics. The salon, its services and its team reach
 * the booking page from the server, through `listBookableServices`.
 */

/** Prices arrive as numbers or Prisma Decimals, which serialise as strings. */
const money = z.preprocess(
  value =>
    typeof value === 'object' && value !== null ? String(value) : value,
  z.union([z.number(), z.string()])
);

/** Dates leave as ISO strings either way. */
const instant = z.union([z.date(), z.string()]);

const publicSlot = z.object({
  startTime: instant,
  endTime: instant,
  staffId: z.string(),
  staffName: z.string(),
  isAvailable: z.boolean(),
  totalDuration: z.number(),
  totalPrice: money,
  services: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        duration: z.number(),
        price: money,
      })
    )
    .optional(),
});

export const PublicAvailabilityResponse = z.object({
  availableSlots: z.array(publicSlot),
  alternatives: z.array(publicSlot),
  nextAvailableDate: z.string().nullish(),
  requestedDate: z.string(),
  timezone: z.string(),
  totalSlotsFound: z.number(),
});

const optionalText = z.string().optional();

export const PublicBookingCreatedResponse = z.object({
  appointment: z.object({
    id: z.string(),
    confirmationNumber: z.string(),
    dateTime: instant,
    services: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        duration: z.number(),
        price: money,
      })
    ),
    staff: z.object({
      id: z.string(),
      displayName: z.string(),
      title: optionalText,
    }),
    // The client's own details, echoed to the client who just typed them.
    client: z.object({
      firstName: z.string(),
      lastName: z.string(),
      email: z.string(),
      phone: z.string(),
    }),
    totalDuration: z.number(),
    totalPrice: money,
    notes: optionalText,
    business: z.object({
      name: z.string(),
      address: optionalText,
      phone: optionalText,
      email: optionalText,
    }),
  }),
  confirmationSent: z.boolean(),
  /** Where whoever just booked it can change it, while they can (#84). */
  managePath: optionalText,
  message: z.string(),
});

/** The times a client can move their own visit to (#84). */
export const PublicVisitTimesResponse = z.object({
  times: z.array(z.object({ startTime: instant, endTime: instant })),
  /** The next day with times, when this one has none. */
  nextDate: z.string().nullable(),
});

/** A client moved or cancelled their own visit; whether an email went out. */
export const PublicVisitChangedResponse = z.object({ emailed: z.boolean() });

/** What a client gets by email from one salon, as they just chose it (#282). */
export const PublicEmailChoicesResponse = z.object({
  reminders: z.boolean(),
  offers: z.boolean(),
});
