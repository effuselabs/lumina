import type { LogoPlate } from '@/lib/branding/logo-plate';
// Public Booking Interface Types

import type { BookingPresetId } from '@/lib/design/tokens';

export interface BusinessInfo {
  id: string;
  name: string;
  logo?: string;
  /** The plate the logo needs in both themes, if any (lib/branding/logo-plate.ts). */
  logoPlate?: LogoPlate;
  address?: string;
  city?: string;
  phone?: string;
  email?: string;
  /** The salon's own zone: every time on its booking page is in it. */
  timezone: string;
  businessHours: BusinessHours[];
  /** The colour of the band at the top of its booking page (P4). */
  preset: BookingPresetId;
  /** ISO 4217, for its prices. */
  currency: string;
  /** How many services one booking may hold. */
  maxServicesPerBooking: number;
  policies?: BusinessPolicies;
  isActive: boolean;
  publicBookingEnabled: boolean;
}

interface BusinessHours {
  dayOfWeek: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  openTime: string | null; // HH:MM format
  closeTime: string | null; // HH:MM format
  isClosed: boolean;
}

interface BusinessPolicies {
  cancellationPolicy?: string;
  noShowPolicy?: string;
  preparationInstructions?: string;
  advanceBookingDays?: number;
  minimumNoticeHours?: number;
}

export interface TimeSlot {
  startTime: Date;
  endTime: Date;
  staffId: string;
  staffName: string;
  isAvailable: boolean;
  totalDuration: number;
  totalPrice: number;
}

// Error Types
export enum PublicBookingErrorType {
  BUSINESS_NOT_FOUND = 'BUSINESS_NOT_FOUND',
  BUSINESS_INACTIVE = 'BUSINESS_INACTIVE',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  SLOT_UNAVAILABLE = 'SLOT_UNAVAILABLE',
  INVALID_CLIENT_DATA = 'INVALID_CLIENT_DATA',
  BOOKING_CONFLICT = 'BOOKING_CONFLICT',
  SYSTEM_ERROR = 'SYSTEM_ERROR',
}
