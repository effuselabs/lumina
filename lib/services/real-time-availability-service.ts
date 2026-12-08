/**
 * Real-time Availability Service for Public Booking Interface
 *
 * Integrates with Calendar Infrastructure to provide real-time availability
 * checking with conflict detection and caching for the public booking interface.
 *
 * Requirements: 1.3, 6.1, 6.2, 6.3, 6.5, 10.1
 *
 * @version 1.0.0
 * @author Lumina Development Team
 */

import { prisma } from '@/lib/prisma';
import {
  AvailabilityCalculator,
  AvailabilityQuery,
} from './availability-calculator';
import { earliestStart, onlineNoticeHours } from '@/lib/booking/booking-rules';
import { CalendarIntegration } from './calendar-integration';

// Public booking specific types
export interface PublicAvailabilityRequest {
  businessId: string;
  serviceIds: string[];
  date: Date;
  staffId?: string;
  duration?: number;
  /**
   * When the requested day has no slots, also search forward for the next day
   * that does. Defaults to true for callers; set false internally to stop the
   * lookahead recursing.
   *
   * This exists because the lookahead used to be unconditional: a day with no
   * slots called findNextAvailableDate, which called getAvailableSlots for each
   * of the next 14 days, each of which — finding no slots — searched 14 more.
   * With no availability anywhere the call count grows as 14^depth, so the
   * endpoint never returned. See the regression test in
   * __tests__/lib/services/real-time-availability-service.test.ts.
   */
  includeNextAvailableDate?: boolean;
  /**
   * Whose rules the times follow (`lib/services/booking-engine.ts`). Online
   * by default. At the desk, services and stylists that are not offered
   * online count, there is no minimum notice, and the salon need not take
   * online bookings at all.
   */
  rules?: 'online' | 'desk';
}

interface PublicTimeSlot {
  startTime: Date;
  endTime: Date;
  staffId: string;
  staffName: string;
  isAvailable: boolean;
  totalDuration: number;
  totalPrice: number;
  services: Array<{
    id: string;
    name: string;
    duration: number;
    price: number;
  }>;
  metadata?: {
    cacheHit?: boolean;
    validationTime?: number;
    conflictChecked?: boolean;
  };
}

export interface PublicAvailabilityResult {
  slots: PublicTimeSlot[];
  nextAvailableDate?: string;
  metadata: {
    totalSlots: number;
    availableSlots: number;
    calculationTime: number;
    cacheHitRate: number;
    realTimeValidation: boolean;
    servicesValidated: string[];
  };
}

/**
 * Real-time Availability Service
 *
 * Provides real-time availability checking for public booking interface
 * with integration to Calendar Infrastructure
 */
export class RealTimeAvailabilityService {
  private static readonly SLOT_INTERVAL_MINUTES = 15;
  private static readonly MAX_SLOTS_PER_DAY = 50;
  private static readonly CACHE_TTL_SECONDS = 300; // 5 minutes

  /**
   * Get available time slots for public booking
   * Requirements: 1.3, 6.1, 6.2, 6.3, 10.1
   */
  static async getAvailableSlots(
    request: PublicAvailabilityRequest
  ): Promise<PublicAvailabilityResult> {
    const startTime = Date.now();
    let cacheHits = 0;
    let totalQueries = 0;

    try {
      // Validate business and services
      const rules = request.rules ?? 'online';
      const { minimumNoticeHours } = await this.validateBusinessAndServices(
        request.businessId,
        request.serviceIds,
        rules
      );
      // Nothing that has started, or starts sooner than the salon's notice.
      // The calculator lays out a whole day, so today's list held times
      // that had already gone; the booking page opens on today, and booking
      // one failed with "Cannot book appointments in the past". The booking
      // engine refuses by the same rule, so a time offered can be booked.
      const earliest = earliestStart(
        rules,
        new Date(),
        minimumNoticeHours
      ).getTime();

      // Get service details for duration and pricing
      const services = await this.getServiceDetails(
        request.businessId,
        request.serviceIds,
        rules
      );
      // A caller may ask for a longer slot than the services need, never a
      // shorter one: the slot has to hold every service it is offered for.
      const servicesDuration = services.reduce(
        (sum, service) => sum + service.duration,
        0
      );
      const totalDuration = Math.max(request.duration ?? 0, servicesDuration);
      const totalPrice = services.reduce(
        (sum, service) => sum + Number(service.price),
        0
      );

      // Get qualified staff for the services
      const qualifiedStaff = await this.getQualifiedStaff(
        request.businessId,
        request.serviceIds,
        request.staffId,
        rules
      );

      if (qualifiedStaff.length === 0) {
        return {
          slots: [],
          metadata: {
            totalSlots: 0,
            availableSlots: 0,
            calculationTime: Date.now() - startTime,
            cacheHitRate: 0,
            realTimeValidation: true,
            servicesValidated: request.serviceIds,
          },
        };
      }

      // Calculate availability for each qualified staff member
      const allSlots: PublicTimeSlot[] = [];

      for (const staff of qualifiedStaff) {
        totalQueries++;

        try {
          // Use Calendar Infrastructure for availability calculation
          const availabilityQuery: AvailabilityQuery = {
            businessId: request.businessId,
            staffId: staff.id,
            date: request.date,
            duration: totalDuration,
            serviceId: request.serviceIds[0], // Use first service for calculation
          };

          const availabilityResult =
            await AvailabilityCalculator.calculateAvailability(
              availabilityQuery
            );

          if (availabilityResult.metadata.cacheHit) {
            cacheHits++;
          }

          // The calculator has already run the conflict engine on every
          // slot it returns, so `isAvailable` is the answer. This loop used to
          // validate each slot again through CalendarIntegration, which runs
          // the calculator and the conflict engine a second time: 561
          // statements for one day's listing, against 172 without it (#62).
          // The booking write is what
          // guarantees a slot is free, under the staff lock; a listing only
          // has to be right when it is drawn.
          for (const slot of availabilityResult.slots) {
            if (!slot.isAvailable) continue;
            if (slot.startTime.getTime() < earliest) continue;
            allSlots.push({
              startTime: slot.startTime,
              endTime: slot.endTime,
              staffId: staff.id,
              staffName: staff.displayName,
              isAvailable: true,
              totalDuration,
              totalPrice,
              services: services.map(service => ({
                id: service.id,
                name: service.name,
                duration: service.duration,
                price: Number(service.price),
              })),
              metadata: {
                cacheHit: availabilityResult.metadata.cacheHit,
                conflictChecked: true,
              },
            });
          }
        } catch (error) {
          console.error(
            `Error calculating availability for staff ${staff.id}:`,
            error
          );
          // Continue with other staff members
        }
      }

      // Sort slots by start time
      allSlots.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

      // Limit slots and find next available date if needed.
      // The lookahead is skipped when this call IS the lookahead — otherwise
      // each searched day searches 14 more and the work grows as 14^depth.
      //
      // Asked for anyone, a time is offered once, with the first stylist
      // free then. Five stylists free at 9:00 used to be five 9:00 slots,
      // and the cap below then ended a 9-to-6 day at noon.
      const offered = request.staffId
        ? allSlots
        : allSlots.filter(
            (slot, index) =>
              index === 0 ||
              slot.startTime.getTime() !==
                allSlots[index - 1].startTime.getTime()
          );
      const limitedSlots = offered.slice(0, this.MAX_SLOTS_PER_DAY);
      const shouldLookAhead = request.includeNextAvailableDate !== false;
      const nextAvailableDate =
        limitedSlots.length === 0 && shouldLookAhead
          ? await this.findNextAvailableDate(request)
          : undefined;

      const cacheHitRate =
        totalQueries > 0 ? (cacheHits / totalQueries) * 100 : 0;

      return {
        slots: limitedSlots,
        nextAvailableDate,
        metadata: {
          totalSlots: allSlots.length,
          availableSlots: limitedSlots.length,
          calculationTime: Date.now() - startTime,
          cacheHitRate: Math.round(cacheHitRate * 100) / 100,
          realTimeValidation: true,
          servicesValidated: request.serviceIds,
        },
      };
    } catch (error) {
      console.error('Error in real-time availability service:', error);
      throw new Error(
        `Availability calculation failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Invalidate availability cache for real-time updates
   * Requirements: 6.5
   */
  static async invalidateAvailabilityCache(
    businessId: string,
    staffId?: string,
    dateRange?: { startDate: Date; endDate: Date }
  ): Promise<void> {
    try {
      await CalendarIntegration.invalidateAvailabilityCache({
        businessId,
        staffId,
        dateRange,
        type: staffId ? 'staff_availability' : 'business_hours',
      });
    } catch (error) {
      console.error('Error invalidating availability cache:', error);
      // Don't throw - cache invalidation failures shouldn't break the application
    }
  }

  /**
   * Warm availability cache for upcoming dates
   * Requirements: 6.5, 10.1
   */
  static async warmAvailabilityCache(
    businessId: string,
    staffIds: string[],
    dateRange: { startDate: Date; endDate: Date }
  ): Promise<void> {
    try {
      await CalendarIntegration.warmAvailabilityCache(
        businessId,
        staffIds,
        dateRange
      );
    } catch (error) {
      console.error('Error warming availability cache:', error);
      // Don't throw - cache warming failures shouldn't break the application
    }
  }

  /**
   * Get cache performance metrics
   * Requirements: 10.1
   */
  static getCacheMetrics() {
    return CalendarIntegration.getCacheMetrics();
  }

  // Private helper methods

  /**
   * Validate business exists and services are available for online booking
   */
  /** Throws unless the salon takes online bookings for these services. */
  private static async validateBusinessAndServices(
    businessId: string,
    serviceIds: string[],
    rules: 'online' | 'desk'
  ): Promise<{ minimumNoticeHours: number }> {
    const online = rules === 'online';
    // Validate business
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        bookingEnabled: true,
        onlineBooking: true,
        publicBookingConfig: { select: { minimumNoticeHours: true } },
      },
    });

    if (!business) {
      throw new Error('Business not found');
    }

    if (online && (!business.bookingEnabled || !business.onlineBooking)) {
      throw new Error('Online booking is not enabled for this business');
    }

    // Validate services
    const services = await prisma.service.findMany({
      where: {
        id: { in: serviceIds },
        businessId,
        isActive: true,
        ...(online && { isOnline: true }),
      },
    });

    if (services.length !== serviceIds.length) {
      throw new Error(
        'One or more services are not available for online booking'
      );
    }

    return {
      minimumNoticeHours: onlineNoticeHours(business.publicBookingConfig),
    };
  }

  /**
   * Get service details for duration and pricing calculations
   */
  private static async getServiceDetails(
    businessId: string,
    serviceIds: string[],
    rules: 'online' | 'desk'
  ) {
    return await prisma.service.findMany({
      where: {
        id: { in: serviceIds },
        businessId,
        isActive: true,
        ...(rules === 'online' && { isOnline: true }),
      },
      select: {
        id: true,
        name: true,
        duration: true,
        price: true,
      },
    });
  }

  /**
   * Get qualified staff members who can perform the requested services
   */
  private static async getQualifiedStaff(
    businessId: string,
    serviceIds: string[],
    specificStaffId: string | undefined,
    rules: 'online' | 'desk'
  ) {
    const staff = await prisma.staff.findMany({
      where: {
        businessId,
        isActive: true,
        ...(rules === 'online' && { acceptsOnlineBookings: true }),
        ...(specificStaffId && { id: specificStaffId }),
        services: {
          some: {
            serviceId: { in: serviceIds },
          },
        },
      },
      include: {
        services: {
          where: {
            serviceId: { in: serviceIds },
          },
        },
      },
    });

    // Filter staff who can perform ALL required services
    return staff.filter(staffMember => {
      const staffServiceIds = staffMember.services.map(s => s.serviceId);
      return serviceIds.every(serviceId => staffServiceIds.includes(serviceId));
    });
  }

  /**
   * Find the next available date when no slots are available on the requested date
   */
  private static async findNextAvailableDate(
    request: PublicAvailabilityRequest
  ): Promise<string | undefined> {
    const maxDaysToSearch = 14;
    const currentDate = new Date(request.date);

    for (let dayOffset = 1; dayOffset <= maxDaysToSearch; dayOffset++) {
      const nextDate = new Date(currentDate);
      nextDate.setDate(currentDate.getDate() + dayOffset);

      try {
        const nextDayRequest: PublicAvailabilityRequest = {
          ...request,
          date: nextDate,
          // Critical: without this the searched day searches its own next 14
          // days, and so on. This is what made the endpoint hang.
          includeNextAvailableDate: false,
        };

        const result = await this.getAvailableSlots(nextDayRequest);

        if (result.slots.length > 0) {
          return nextDate.toISOString().split('T')[0]; // Return YYYY-MM-DD format
        }
      } catch (error) {
        console.error(
          `Error checking availability for ${nextDate.toISOString()}:`,
          error
        );
        // Continue searching other dates
      }
    }

    return undefined; // No availability found in the next 14 days
  }
}
