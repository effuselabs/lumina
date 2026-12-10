import { z } from 'zod';
import { brand } from '@/lib/design/tokens';

/**
 * A business's profile as PATCH /api/business/[businessId] takes it, every
 * field optional there. Onboarding builds its own request
 * (lib/onboarding/onboarding-draft.ts) for POST /api/business.
 */
export const businessProfileSchema = z.object({
  name: z.string().min(2, 'Business name must be at least 2 characters'),
  description: z.string().optional(),
  email: z
    .string()
    .email('Please enter a valid email address')
    .optional()
    .or(z.literal('')),
  phone: z.string().optional(),
  website: z
    .string()
    .url('Please enter a valid website URL')
    .optional()
    .or(z.literal('')),
  address: z.string().min(5, 'Please enter a complete address'),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(1, 'State/Province is required'),
  zipCode: z.string().min(3, 'Please enter a valid postal code'),
  country: z.string().default('US'),
  timezone: z.string().default('America/New_York'),
  financialModel: z.enum(['COMMISSION', 'CHAIR_RENTAL', 'HOURLY', 'HYBRID'], {
    error: 'Please select a financial model',
  }),
  currency: z.string().default('USD'),
  bookingEnabled: z.boolean().default(true),
  onlineBooking: z.boolean().default(true),
  requireDeposit: z.boolean().default(false),
  depositAmount: z.number().min(0).optional(),
  cancellationPolicy: z.string().optional(),
  primaryColor: z.string().default(brand.gold),
  operatingHours: z
    .record(
      z.string(),
      z.object({
        isOpen: z.boolean(),
        openTime: z.string().optional(),
        closeTime: z.string().optional(),
      })
    )
    .optional(),
});

// Default operating hours
export const defaultOperatingHours = {
  monday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
  tuesday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
  wednesday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
  thursday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
  friday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
  saturday: { isOpen: true, openTime: '09:00', closeTime: '17:00' },
  sunday: { isOpen: false, openTime: '', closeTime: '' },
};
