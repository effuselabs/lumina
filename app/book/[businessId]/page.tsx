import { BookingFlow } from '@/components/booking/flow/booking-flow';
import { bookingDays, salonToday } from '@/lib/booking/booking-days';
import { bookingPresets } from '@/lib/design/tokens';
import { closedDates } from '@/lib/services/closed-dates';
import { getBusinessForPublicBooking } from '@/lib/services/business-service';
import { listBookableServices } from '@/lib/services/public-booking-catalogue';

interface BookingPageProps {
  params: Promise<{ businessId: string }>;
}

/**
 * The days on offer: from today at the salon, as far ahead as it takes
 * bookings, within reason for a strip of days.
 */
const MAX_DAYS = 60;

/**
 * A salon's public booking page (#158). The layout draws the storefront and
 * has already turned away a salon that does not take online bookings; this
 * renders its menu on the server and hands the flow what it needs.
 */
export default async function BookingPage(props: BookingPageProps) {
  const { businessId } = await props.params;
  const [business, services] = await Promise.all([
    getBusinessForPublicBooking(businessId),
    listBookableServices(businessId),
  ]);
  const span = Math.min(
    (business.policies?.advanceBookingDays ?? 30) + 1,
    MAX_DAYS
  );

  const today = salonToday(business.timezone);
  const days = bookingDays(today, span);
  // A date's own hours stand in for the week's (#270).
  const special = await closedDates(business.id, today);
  const closedDays = days
    .filter(({ date, weekday }) => {
      const own = special.find(each => each.from <= date && date <= each.until);
      return own
        ? !own.hours
        : business.businessHours.some(
            day => day.dayOfWeek === weekday && day.isClosed
          );
    })
    .map(({ date }) => date);

  return (
    <BookingFlow
      salon={{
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
        band: {
          light: bookingPresets[business.preset].light,
          dark: bookingPresets[business.preset].dark,
        },
        maxServices: business.maxServicesPerBooking,
      }}
      services={services}
      days={days.map(({ date }) => date)}
      closedDays={closedDays}
    />
  );
}
