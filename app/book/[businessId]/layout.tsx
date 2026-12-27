import { PublicBookingLayout } from '@/components/booking/public-booking-layout';
import { getBusinessForPublicBooking } from '@/lib/services/business-service';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';

interface PublicBookingLayoutProps {
  children: React.ReactNode;
  params: Promise<{ businessId: string }>;
}

export async function generateMetadata(props: {
  params: Promise<{ businessId: string }>;
}): Promise<Metadata> {
  const params = await props.params;
  try {
    const business = await getBusinessForPublicBooking(params.businessId);

    return {
      title: `Book an appointment - ${business.name}`,
      description: `Choose a service and a time at ${business.name}, and book it online.`,
      robots: 'index, follow',
      // A salon's booking link is the salon's: shared, it previews as the
      // salon's own card (opengraph-image.tsx beside this file), never as
      // Lumina's (docs/visual-language.md).
      openGraph: { title: business.name },
    };
  } catch (_error) {
    return {
      title: 'Book an appointment',
      description: 'Book your appointment online',
    };
  }
}

export default async function BookingLayout(props: PublicBookingLayoutProps) {
  const params = await props.params;

  const { children } = props;

  try {
    const business = await getBusinessForPublicBooking(params.businessId);

    return (
      <PublicBookingLayout business={business}>{children}</PublicBookingLayout>
    );
  } catch (_error) {
    notFound();
  }
}
