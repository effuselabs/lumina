import { auth } from '@/auth';
import { brand } from '@/lib/design/tokens';
import { prisma } from '@/lib/prisma';
import {
  businessHoursRows,
  staffAvailabilityForOpenHours,
  weeklyHoursSchema,
} from '@/lib/services/business-hours';
import { defaultOperatingHours } from '@/lib/validations/business';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

// Validation schema for business creation
const businessSchema = z.object({
  name: z
    .string()
    .min(2, 'Business name must be at least 2 characters')
    .max(255),
  description: z.string().optional(),
  // Optional, and the onboarding form sends a blank field as ''. Without the
  // literal, an owner who skipped it was refused at the very last step.
  email: z.string().email('Invalid email format').optional().or(z.literal('')),
  phone: z.string().optional(),
  website: z.string().url('Invalid website URL').optional().or(z.literal('')),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  zipCode: z.string().optional(),
  country: z.string().default('US'),
  // Every time the salon shows and every slot it offers is in this zone, so a
  // name Intl can't use is refused here rather than failing on first use.
  timezone: z
    .string()
    .refine(isTimeZone, 'Unknown time zone')
    .default('America/New_York'),
  financialModel: z
    .enum(['COMMISSION', 'CHAIR_RENTAL', 'HOURLY', 'HYBRID'])
    .default('COMMISSION'),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/, 'Currency is a three-letter code')
    .default('USD'),
  bookingEnabled: z.boolean().default(true),
  onlineBooking: z.boolean().default(true),
  requireDeposit: z.boolean().default(false),
  depositAmount: z.number().optional(),
  cancellationPolicy: z.string().max(2000).optional(),
  operatingHours: weeklyHoursSchema.default(defaultOperatingHours),
  logo: z.string().optional(),
  primaryColor: z.string().default(brand.gold),
  // Asked at the end of onboarding. Not stored on the business: it decides
  // whether the owner becomes a bookable stylist (#194).
  ownerTakesAppointments: z.boolean().default(true),
});

function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** "Sarah Jane Doe" → Sarah / Jane Doe. A single word is a first name. */
function splitName(name: string): { firstName: string; lastName: string } {
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return { firstName: firstName || name, lastName: rest.join(' ') };
}

// POST /api/business - Create a new business
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();

    // Validate business data
    const { ownerTakesAppointments, ...validatedData } =
      businessSchema.parse(body);

    // Staff.userId is unique: a person has one stylist profile. An owner who
    // already takes bookings at another salon cannot also take them here, and
    // finding that out halfway through the transaction would be worse.
    if (
      ownerTakesAppointments &&
      (await prisma.staff.findUnique({ where: { userId: session.user.id } }))
    ) {
      return NextResponse.json(
        {
          error:
            'You already take appointments at another salon. Turn off "I take appointments" to set this one up.',
        },
        { status: 409 }
      );
    }

    // Generate a unique slug from the business name
    const baseSlug = validatedData.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    let slug = baseSlug;
    let counter = 1;

    // Ensure slug is unique
    while (await prisma.business.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    }

    // The business, its owner and its opening hours, together or not at all.
    // Hours go in the BusinessHours table because that is what availability
    // reads; the JSON copy alone left a new salon closed every day (#193).
    const business = await prisma.$transaction(async tx => {
      const created = await tx.business.create({
        data: {
          ...validatedData,
          slug,
          // Convert empty strings to null for optional fields
          email: validatedData.email || null,
          phone: validatedData.phone || null,
          website: validatedData.website || null,
          address: validatedData.address || null,
          city: validatedData.city || null,
          state: validatedData.state || null,
          zipCode: validatedData.zipCode || null,
          description: validatedData.description || null,
          cancellationPolicy: validatedData.cancellationPolicy || null,
          depositAmount: validatedData.depositAmount || null,
          logo: validatedData.logo || null,
        },
      });

      await tx.businessUser.create({
        data: {
          businessId: created.id,
          userId: session.user.id,
          role: 'OWNER',
        },
      });

      // The public booking page reads this, not Business.onlineBooking, and
      // a salon without a row got a 404 at /book/[businessId]. Only the seed
      // ever created one.
      await tx.publicBookingConfig.create({
        data: {
          businessId: created.id,
          isEnabled:
            validatedData.bookingEnabled && validatedData.onlineBooking,
        },
      });

      const hours = businessHoursRows(created.id, validatedData.operatingHours);
      await tx.businessHours.createMany({ data: hours });

      // Most first salons are one person. Without a stylist, nobody can be
      // booked, and staff otherwise arrive only by invitation.
      if (ownerTakesAppointments) {
        const owner = await tx.user.findUnique({
          where: { id: session.user.id },
          select: { name: true, email: true },
        });
        const name =
          owner?.name?.trim() || owner?.email.split('@')[0] || 'Owner';
        const { firstName, lastName } = splitName(name);

        const stylist = await tx.staff.create({
          data: {
            businessId: created.id,
            userId: session.user.id,
            firstName,
            lastName,
            displayName: firstName,
            isActive: true,
            acceptsOnlineBookings: true,
          },
        });

        await tx.staffAvailability.createMany({
          data: staffAvailabilityForOpenHours(stylist.id, hours),
        });
      }

      return created;
    });

    return NextResponse.json({ business }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }

    console.error('Error creating business:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// GET /api/business - Get current user's businesses
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const businesses = await prisma.businessUser.findMany({
      where: {
        userId: session.user.id,
      },
      include: {
        business: true,
      },
    });

    return NextResponse.json({ businesses });
  } catch (error) {
    console.error('Error fetching businesses:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
