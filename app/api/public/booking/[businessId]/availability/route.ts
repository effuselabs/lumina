import { PublicAvailabilityResponse } from '@/lib/booking/public-responses';
import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  publicBookingRateLimiters,
  publicBookingSecurityHeaders,
  withPublicBookingRateLimit,
} from '../../../../../../lib/security/public-booking-rate-limiter';
import { dateKeyIn } from '@/lib/services/business-time';
import { nextTimes, openTimes } from '@/lib/services/open-times';

// Using dedicated public booking rate limiters

// Validation schema for availability request
const availabilityQuerySchema = z.object({
  serviceIds: z.string().transform(val => val.split(',').filter(Boolean)),
  staffId: z.string().cuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A date looks like 2026-03-14'),
});

// Error types
enum AvailabilityErrorType {
  BUSINESS_NOT_FOUND = 'BUSINESS_NOT_FOUND',
  BUSINESS_INACTIVE = 'BUSINESS_INACTIVE',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INVALID_DATE = 'INVALID_DATE',
  NO_SERVICES = 'NO_SERVICES',
  SYSTEM_ERROR = 'SYSTEM_ERROR',
}

class AvailabilityError extends Error {
  type: AvailabilityErrorType;
  userMessage: string;

  constructor(
    type: AvailabilityErrorType,
    message: string,
    userMessage: string
  ) {
    super(message);
    this.type = type;
    this.userMessage = userMessage;
    this.name = 'AvailabilityError';
  }
}

// Business context validation (simplified for availability)
async function validateBusinessForAvailability(businessId: string) {
  try {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        name: true,
        bookingEnabled: true,
        onlineBooking: true,
        timezone: true,
      },
    });

    if (!business) {
      throw new AvailabilityError(
        AvailabilityErrorType.BUSINESS_NOT_FOUND,
        'Business not found',
        'This booking link doesn’t lead to a salon. Check it, or ask the salon for a new one.'
      );
    }

    if (!business.bookingEnabled || !business.onlineBooking) {
      throw new AvailabilityError(
        AvailabilityErrorType.BUSINESS_INACTIVE,
        'Booking disabled for business',
        'This salon isn’t taking online bookings right now. Call them to book.'
      );
    }

    return business;
  } catch (error) {
    if (error instanceof AvailabilityError) {
      throw error;
    }

    throw new AvailabilityError(
      AvailabilityErrorType.SYSTEM_ERROR,
      'System error during business validation',
      'The times couldn’t be loaded. Try again in a moment.'
    );
  }
}

// GET /api/public/booking/[businessId]/availability
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const params = await props.params;
  try {
    // Apply rate limiting
    const rateLimitResult = await withPublicBookingRateLimit(
      request,
      publicBookingRateLimiters.availability
    );

    if (!rateLimitResult.success) {
      return NextResponse.json(
        {
          error: {
            type: 'RATE_LIMIT_EXCEEDED',
            message: 'Too many availability requests',
            userMessage:
              'Too many tries in a row. Wait a minute, then try again.',
          },
        },
        {
          status: 429,
          headers: {
            ...publicBookingSecurityHeaders,
            ...rateLimitResult.headers,
          },
        }
      );
    }

    // Validate business context. Keep the row: its timezone is what every
    // time in the response means, and the browser cannot guess it.
    const business = await validateBusinessForAvailability(params.businessId);

    // Parse and validate query parameters
    const { searchParams } = new URL(request.url);
    const queryParams = {
      serviceIds: searchParams.get('serviceIds') || '',
      staffId: searchParams.get('staffId') || undefined,
      date: searchParams.get('date') || '',
    };

    const validatedQuery = availabilityQuerySchema.parse(queryParams);

    const wanted = {
      businessId: params.businessId,
      serviceIds: validatedQuery.serviceIds,
      staffId: validatedQuery.staffId,
      date: validatedQuery.date,
    };
    const times = await openTimes(wanted);
    // An empty day comes with other times to offer.
    const alternatives = times.length === 0 ? await nextTimes(wanted) : [];

    const response = {
      availableSlots: times,
      alternatives,
      nextAvailableDate:
        alternatives[0] &&
        dateKeyIn(alternatives[0].startTime, business.timezone),
      requestedDate: validatedQuery.date,
      // Slot instants are absolute; rendering them without this shows the
      // viewer's own zone, which is how a 9-to-6 salon offered 4 AM slots.
      timezone: business.timezone,
      totalSlotsFound: times.length,
    };

    return NextResponse.json(PublicAvailabilityResponse.parse(response), {
      headers: {
        ...publicBookingSecurityHeaders,
        ...rateLimitResult.headers,
        // Long enough to go back a step without asking again.
        'Cache-Control': 'private, max-age=30',
      },
    });
  } catch (error) {
    console.error('Error in availability endpoint:', error);

    if (error instanceof AvailabilityError) {
      return NextResponse.json(
        { error },
        {
          status:
            error.type === AvailabilityErrorType.BUSINESS_NOT_FOUND ? 404 : 400,
          headers: publicBookingSecurityHeaders,
        }
      );
    }

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          error: {
            type: AvailabilityErrorType.VALIDATION_ERROR,
            message: 'The request didn’t validate',
            userMessage: 'Choose your services and the day again.',
            details: error.issues,
          },
        },
        {
          status: 400,
          headers: publicBookingSecurityHeaders,
        }
      );
    }

    return NextResponse.json(
      {
        error: {
          type: AvailabilityErrorType.SYSTEM_ERROR,
          message: 'That didn’t work. Try again in a moment.',
          userMessage: 'The times couldn’t be loaded. Try again in a moment.',
        },
      },
      {
        status: 500,
        headers: publicBookingSecurityHeaders,
      }
    );
  }
}
