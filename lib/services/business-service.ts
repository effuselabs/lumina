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
 * A salon's public booking details. Cached per request: the booking page's
 * metadata, layout and page each ask for them, and get one query between them.
 */
export const getBusinessForPublicBooking = cache(
  async function getBusinessForPublicBooking(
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
          'Sorry, this business is not available for online booking.'
        );
      }

      if (!business.publicBookingConfig?.isEnabled) {
        throw new PublicBookingError(
          PublicBookingErrorType.BUSINESS_INACTIVE,
          'Public booking not enabled for this business',
          'Online booking is not currently available for this business. Please contact them directly.'
        );
      }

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
        preset: presetOf(business.publicBookingConfig.brandPreset),
        currency: business.currency,
        maxServicesPerBooking:
          business.publicBookingConfig.maxServicesPerBooking,
        policies: {
          cancellationPolicy: business.cancellationPolicy || undefined,
          noShowPolicy: business.noShowPolicy || undefined,
          preparationInstructions:
            business.preparationInstructions || undefined,
          advanceBookingDays: business.publicBookingConfig.advanceBookingDays,
          minimumNoticeHours: business.publicBookingConfig.minimumNoticeHours,
        },
        isActive: business.isActive,
        publicBookingEnabled: business.publicBookingConfig.isEnabled,
      };

      return businessInfo;
    } catch (error) {
      if (error instanceof PublicBookingError) {
        throw error;
      }

      console.error('Error fetching business for public booking:', error);
      throw new PublicBookingError(
        PublicBookingErrorType.SYSTEM_ERROR,
        'Failed to fetch business information',
        'We encountered an error loading the business information. Please try again later.'
      );
    }
  }
);
