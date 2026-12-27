import type { Salon } from '@/components/booking/flow/booking-flow';
import { bookingPresets } from '@/lib/design/tokens';
import type { BusinessInfo } from '@/types/booking';

/** What the booking flow and the ticket need to know about the salon. */
export function flowSalon(business: BusinessInfo): Salon {
  const { light, dark } = bookingPresets[business.preset];
  return {
    id: business.id,
    name: business.name,
    timezone: business.timezone,
    currency: business.currency,
    address: business.address,
    city: business.city,
    phone: business.phone,
    logo: business.logo,
    logoPlate: business.logoPlate,
    preset: business.preset,
    band: { light, dark },
    maxServices: business.maxServicesPerBooking,
  };
}
