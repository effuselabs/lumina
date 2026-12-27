import { cache } from 'react';
import { PublicBookingError } from '@/lib/errors/public-booking-error';
import { prisma } from '@/lib/prisma';
import { plateOf } from '@/lib/branding/logo-plate';
import { BusinessInfo, PublicBookingErrorType } from '@/types/booking';
import {
  type BookingPresetId,
  bookingPresets,
  defaultBookingPreset,
} from '@/lib/design/tokens';

/** The stored preset, if it is still one of the eight; otherwise the default. */
export function presetOf(stored: string | null): BookingPresetId {
  return stored !== null && Object.hasOwn(bookingPresets, stored)
    ? (stored as BookingPresetId)
    : defaultBookingPreset;
}

/**
 * A salon as its clients see it, whether or not it takes bookings online: a
 * client with a visit there still has a page for it (#84). Cached per
 * request, so a page's metadata, layout and body get one query between them.
 */
export const getSalonStorefront = cache(async function getSalonStorefront(
  businessId: string
): Promise<BusinessInfo> {
  try {
    const business = await prisma.business.findUnique({
      where: {
        id: businessId,
        isActive: true,
      },
      include: {
        businessHours: {
          orderBy: {
            dayOfWeek: 'asc',
          },
        },
        publicBookingConfig: true,
        logoImage: { select: { plate: true } },
      },
    });

    if (!business) {
      throw new PublicBookingError(
        PublicBookingErrorType.BUSINESS_NOT_FOUND,
        'Business not found or inactive',
        'This booking link doesn’t lead to a salon. Check it, or ask the salon for a new one.'
      );
    }

    const config = business.publicBookingConfig;
    // Transform database model to BusinessInfo type
    const businessInfo: BusinessInfo = {
      id: business.id,
      name: business.name,
      logo: business.logo || undefined,
      logoPlate: plateOf(business.logoImage?.plate) ?? undefined,
      address: business.address || undefined,
      city: business.city || undefined,
      phone: business.phone || undefined,
      email: business.email || undefined,
      businessHours: business.businessHours.map(hours => ({
        dayOfWeek: hours.dayOfWeek,
        openTime: hours.openTime,
        closeTime: hours.closeTime,
        isClosed: hours.isClosed,
      })),
      timezone: business.timezone,
      preset: presetOf(config?.brandPreset ?? null),
      currency: business.currency,
      maxServicesPerBooking: config?.maxServicesPerBooking ?? 1,
      policies: {
        cancellationPolicy: business.cancellationPolicy || undefined,
        noShowPolicy: business.noShowPolicy || undefined,
        preparationInstructions: business.preparationInstructions || undefined,
        advanceBookingDays: config?.advanceBookingDays,
        minimumNoticeHours: config?.minimumNoticeHours,
      },
      isActive: business.isActive,
      publicBookingEnabled: Boolean(config?.isEnabled),
    };

    return businessInfo;
  } catch (error) {
    if (error instanceof PublicBookingError) {
      throw error;
    }

    console.error('Error fetching business for public booking:', error);
    throw new PublicBookingError(
      PublicBookingErrorType.SYSTEM_ERROR,
      'The business wasn’t read',
      'The booking page couldn’t be loaded. Try again in a moment.'
    );
  }
});

/** The same, for its booking page: a salon that has it switched off throws. */
export async function getBusinessForPublicBooking(
  businessId: string
): Promise<BusinessInfo> {
  const salon = await getSalonStorefront(businessId);
  if (!salon.publicBookingEnabled) {
    throw new PublicBookingError(
      PublicBookingErrorType.BUSINESS_INACTIVE,
      'Public booking not enabled for this business',
      'This salon isn’t taking online bookings right now. Call them to book.'
    );
  }
  return salon;
}
