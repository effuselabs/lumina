import { PublicBookingLayout } from '@/components/booking/public-booking-layout';
import { VisitManager } from '@/components/booking/visit/visit-manager';
import { displayFont } from '@/app/fonts/display';
import { flowSalon } from '@/lib/booking/flow-salon';
import { visitFromLink } from '@/lib/booking/visit-link';
import { getSalonStorefront } from '@/lib/services/business-service';
import { clientVisit } from '@/lib/services/client-visit';
import { closedAmong } from '@/lib/services/closed-dates';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

/** Whoever has this address can cancel the visit, so it goes nowhere else. */
export const metadata: Metadata = {
  title: 'Your appointment',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/**
 * A client's own visit, from the link in their email (#84). Public: the
 * signature in the address is the check, and it opens that one visit.
 */
export default async function VisitPage(props: {
  params: Promise<{ visit: string }>;
}) {
  const { visit: signed } = await props.params;
  const id = visitFromLink(signed);
  const visit = id ? await clientVisit(id) : null;
  if (!visit) notFound();

  const business = await getSalonStorefront(visit.businessId);
  const closedDays = await closedAmong(business, visit.days);

  return (
    <div className={displayFont}>
      <PublicBookingLayout business={business}>
        <VisitManager
          signed={signed}
          visit={visit}
          salon={flowSalon(business)}
          email={business.email}
          closedDays={closedDays}
          cancellationPolicy={business.policies?.cancellationPolicy}
          bookPath={
            business.publicBookingEnabled ? `/book/${business.id}` : null
          }
        />
      </PublicBookingLayout>
    </div>
  );
}
