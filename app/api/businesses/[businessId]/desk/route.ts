import { auth } from '@/auth';
import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { announceBooking } from '@/lib/services/booking-announcements';
import { HEALTH_MAX } from '@/lib/clients/health';
import { canBookAnyTime } from '@/lib/booking/booking-rules';
import {
  BookingError,
  BookingErrorType,
  bookVisit,
} from '@/lib/services/booking-engine';
import { deskCatalogue } from '@/lib/services/desk-booking';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

/**
 * The front desk's booking sheet (#159): what it can book, and booking it.
 * Staff book on the same engine as `/book`, under the desk's rules.
 */

type Params = { params: Promise<{ businessId: string }> };

// GET /api/businesses/[businessId]/desk — the salon, its menu and its stylists
export async function GET(_request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  return NextResponse.json(await deskCatalogue(access.businessId, access.role));
}

/** Someone new: a name is enough (#272). A phone or email adds them to Clients. */
const newClient = z.object({
  firstName: z.string().trim().min(1, 'Enter a first name').max(50),
  lastName: z.string().trim().max(50).default(''),
  email: z
    .string()
    .trim()
    .email('Enter a valid email, or leave it empty')
    .max(254)
    .optional()
    .or(z.literal('').transform(() => undefined)),
  phone: z
    .string()
    .trim()
    .min(7, 'Enter a phone number')
    .max(20)
    .regex(/^[\d\s()+.-]+$/, 'Enter a phone number')
    .optional()
    .or(z.literal('').transform(() => undefined)),
});

const deskBookingSchema = z.object({
  serviceIds: z.array(z.string().cuid()).min(1).max(5),
  staffId: z.string().cuid(),
  startTime: z.string().datetime(),
  /** Asked for a time outside the stylist's hours. Owners and managers only. */
  anyTime: z.boolean().default(false),
  /** Over someone already booked then (#274). Owners and managers only. */
  over: z.boolean().default(false),
  client: z.union([
    z.object({ clientId: z.string().cuid() }),
    /** Rebooking: whoever that visit was for. */
    z.object({ sameAs: z.string().cuid() }),
    newClient,
  ]),
  notes: z.string().trim().max(500).optional(),
  /** Allergies and health (#283): kept out of the emails about it. */
  health: z.string().trim().max(HEALTH_MAX).optional(),
});

// POST /api/businesses/[businessId]/desk — book a visit at the desk
export async function POST(request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = deskBookingSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          type: BookingErrorType.VALIDATION_ERROR,
          userMessage: parsed.error.issues[0]?.message ?? 'Check the booking',
          fields: parsed.error.issues.map(issue => issue.path.join('.')),
        },
      },
      { status: 400 }
    );
  }
  const booking = parsed.data;

  if ((booking.anyTime || booking.over) && !canBookAnyTime(access.role)) {
    return NextResponse.json(
      {
        error: {
          type: 'FORBIDDEN',
          userMessage:
            'Only owners and managers can book outside hours or over a visit.',
        },
      },
      { status: 403 }
    );
  }

  try {
    const visit = await bookVisit({
      businessId: access.businessId,
      rules: booking.anyTime ? 'desk-any-time' : 'desk',
      serviceIds: booking.serviceIds,
      staffId: booking.staffId,
      startTime: new Date(booking.startTime),
      over: booking.over,
      client: booking.client,
      notes: booking.notes,
      health: booking.health,
    });

    const session = await auth();
    await announceBooking(visit, {
      notes: booking.notes,
      bookedByEmail: session?.user?.email ?? undefined,
    });

    return NextResponse.json(
      {
        appointment: {
          id: visit.appointment.id,
          startTime: visit.appointment.startTime.toISOString(),
          endTime: visit.appointment.endTime.toISOString(),
          confirmationNumber: visit.appointment.confirmationNumber,
        },
        client: {
          id: visit.client.id,
          isNew: visit.client.isNew,
          name: `${visit.client.firstName} ${visit.client.lastName}`.trim(),
          emailed: Boolean(visit.client.email),
        },
        staff: { id: visit.staff.id, displayName: visit.staff.displayName },
        services: visit.services,
        totalDuration: visit.totalDuration,
        totalPrice: visit.totalPrice,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json(
        {
          error: {
            type: error.type,
            userMessage: error.userMessage,
            alternativeSlots: error.alternativeSlots,
          },
        },
        {
          status: error.type === BookingErrorType.BOOKING_CONFLICT ? 409 : 400,
        }
      );
    }
    console.error('Desk booking failed:', error);
    return NextResponse.json(
      {
        error: {
          type: BookingErrorType.SYSTEM_ERROR,
          userMessage: 'The booking did not go through. Try again.',
        },
      },
      { status: 500 }
    );
  }
}
