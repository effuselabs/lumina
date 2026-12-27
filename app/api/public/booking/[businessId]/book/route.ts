import { PublicBookingCreatedResponse } from '@/lib/booking/public-responses';
import {
  PublicBookingAuditEvent,
  auditPublicBooking,
} from '@/lib/security/public-booking-audit';
import {
  createSecurePublicBookingResponse,
  securePublicBookingPOST,
} from '@/lib/security/public-booking-security-middleware';
import { announceBooking } from '@/lib/services/booking-announcements';
import {
  BookingError,
  BookingErrorType,
  bookVisit,
} from '@/lib/services/booking-engine';
import { NextRequest } from 'next/server';
import { z } from 'zod';

// Using dedicated public booking rate limiters

// Validation schemas
const timeSlotSchema = z.object({
  startTime: z.string().datetime('Invalid start time format'),
  endTime: z.string().datetime('Invalid end time format'),
  staffId: z.string().cuid('Invalid staff ID'),
  totalDuration: z.number().min(1).max(480), // Max 8 hours
  totalPrice: z.number().min(0),
});

const clientDataSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  email: z.string().email('Invalid email format'),
  phone: z
    .string()
    .min(10, 'Phone number must be at least 10 digits')
    .max(20)
    .regex(/^[\d\s()+.-]+$/, 'Invalid phone number'),
  notes: z
    .string()
    .max(500, 'Notes must be less than 500 characters')
    .optional(),
  marketingOptIn: z.boolean().default(false),
});

const bookingRequestSchema = z.object({
  services: z
    .array(z.string().cuid())
    .min(1, 'At least one service is required')
    .max(5),
  timeSlot: timeSlotSchema,
  client: clientDataSchema,
});

/**
 * The response's appointment. The booking itself is made by the booking
 * engine (`lib/services/booking-engine.ts`), the same one the front desk
 * uses; this route adds what is particular to a stranger booking online:
 * CSRF, rate limits, the audit trail and the shape `/book` reads.
 */
interface CreatedAppointment {
  id: string;
  confirmationNumber: string;
  dateTime: Date;
  services: {
    id: string;
    name: string;
    duration: number;
    price: number;
  }[];
  staff: {
    id: string;
    displayName: string;
    title?: string;
  };
  client: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  totalDuration: number;
  totalPrice: number;
  notes?: string;
  business: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
  };
}

// POST /api/public/booking/[businessId]/book
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const params = await props.params;
  const requestStartTime: number = Date.now();
  let validatedData: z.infer<typeof bookingRequestSchema> | null = null;

  try {
    // Apply comprehensive security validation
    const securityResult = await securePublicBookingPOST(
      request,
      params.businessId,
      {
        rateLimiter: 'bookingCreation',
        auditEvent: PublicBookingAuditEvent.BOOKING_INITIATED,
      }
    );

    if (!securityResult.success) {
      return securityResult.response!;
    }

    // Use sanitized data from security middleware
    // The request as sent, validated here. The middleware's sanitised copy
    // drops the totals (its time-slot sanitiser keeps only the times and the
    // stylist), so it cannot be parsed as a booking; the booking engine
    // cleans the names and notes it stores.
    const booking = bookingRequestSchema.parse(await request.json());
    validatedData = booking;

    const visit = await bookVisit({
      businessId: params.businessId,
      rules: 'online',
      serviceIds: booking.services,
      staffId: booking.timeSlot.staffId,
      startTime: new Date(booking.timeSlot.startTime),
      price: booking.timeSlot.totalPrice,
      client: booking.client,
      notes: booking.client.notes,
    });
    const { appointment, business, client, staff, services } = visit;

    const createdAppointment: CreatedAppointment = {
      id: appointment.id,
      confirmationNumber: appointment.confirmationNumber,
      dateTime: appointment.startTime,
      services,
      staff,
      client: {
        firstName: client.firstName,
        lastName: client.lastName,
        // Online, both are required by the schema above.
        email: client.email ?? booking.client.email,
        phone: client.phone ?? booking.client.phone,
      },
      totalDuration: visit.totalDuration,
      totalPrice: visit.totalPrice,
      notes: booking.client.notes,
      business: {
        name: business.name,
        address: business.address,
        phone: business.phone,
        email: business.email,
      },
    };

    const { confirmationSent } = await announceBooking(visit, {
      notes: booking.client.notes,
    });

    // Log successful booking.
    //
    // Guarded, because by this point the appointment exists. Anything that
    // throws between here and the 201 falls into the outer catch, which tells
    // the client the booking failed — so a client who is in fact booked is
    // invited to book again. Audit logging is not worth that; the email and
    // staff-notification calls above are guarded for the same reason.
    const responseTime = Date.now() - requestStartTime;
    try {
      await auditPublicBooking.bookingCompleted(
        params.businessId,
        request,
        {
          appointmentId: appointment.id,
          clientId: client.id ?? undefined,
          serviceIds: booking.services,
          staffId: booking.timeSlot.staffId,
          totalAmount: visit.totalPrice,
          isNewClient: client.isNew,
        },
        responseTime
      );
    } catch (auditError) {
      console.error('Failed to audit completed booking:', auditError);
    }

    return createSecurePublicBookingResponse(
      PublicBookingCreatedResponse.parse({
        appointment: createdAppointment,
        confirmationSent,
        message: 'Appointment booked successfully!',
      }),
      request,
      {
        status: 201,
        addCSRFToken: true,
      }
    );
  } catch (error) {
    console.error('Error in booking creation endpoint:', error);

    // Log booking failure
    const responseTime = Date.now() - requestStartTime;
    await auditPublicBooking.bookingFailed(
      params.businessId,
      request,
      {
        failureReason: error instanceof Error ? error.message : 'Unknown error',
        serviceIds: validatedData?.services,
        staffId: validatedData?.timeSlot?.staffId,
        clientData: validatedData?.client ? 'present' : 'missing',
      },
      error instanceof Error ? error : undefined,
      responseTime
    );

    if (error instanceof BookingError) {
      return createSecurePublicBookingResponse({ error }, request, {
        status: error.type === BookingErrorType.BUSINESS_NOT_FOUND ? 404 : 400,
      });
    }

    if (error instanceof z.ZodError) {
      return createSecurePublicBookingResponse(
        {
          error: {
            type: BookingErrorType.VALIDATION_ERROR,
            message: 'Invalid booking data',
            userMessage: 'Please check your booking information and try again.',
            suggestions: [
              'Verify all required fields are filled',
              'Refresh the page and try again',
            ],
            details: error.issues,
          },
        },
        request,
        {
          status: 400,
        }
      );
    }

    return createSecurePublicBookingResponse(
      {
        error: {
          type: BookingErrorType.SYSTEM_ERROR,
          message: 'Internal server error',
          userMessage:
            'We are experiencing technical difficulties. Please try again.',
          suggestions: [
            'Try refreshing the page',
            'Contact the business directly if the problem persists',
          ],
        },
      },
      request,
      {
        status: 500,
      }
    );
  }
}
