import { BookingFlow } from '@/components/booking/flow/booking-flow';
import { bookingDays, salonToday } from '@/lib/booking/booking-days';
import { flowSalon } from '@/lib/booking/flow-salon';
import { closedAmong } from '@/lib/services/closed-dates';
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

  const days = bookingDays(salonToday(business.timezone), span).map(
    ({ date }) => date
  );
  const closedDays = await closedAmong(business, days);

  return (
    <BookingFlow
      salon={flowSalon(business)}
      services={services}
      days={days}
      closedDays={closedDays}
    />
  );
}
