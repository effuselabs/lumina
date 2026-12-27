import { EmailChoicesForm } from '@/components/booking/visit/email-choices-form';
import { PublicBookingLayout } from '@/components/booking/public-booking-layout';
import { clientFromLink } from '@/lib/booking/email-choices-link';
import { maskEmail } from '@/lib/device/mask';
import { getSalonStorefront } from '@/lib/services/business-service';
import { emailChoices } from '@/lib/services/email-choices';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Your emails',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

/** Which emails a client gets from one salon (#282), on a signed link. */
export default async function EmailChoicesPage(props: {
  params: Promise<{ client: string }>;
}) {
  const { client: signed } = await props.params;
  const id = clientFromLink(signed);
  const choices = id ? await emailChoices(id) : null;
  if (!choices) notFound();
  const business = await getSalonStorefront(choices.businessId);

  return (
    <PublicBookingLayout business={business}>
      <EmailChoicesForm
        signed={signed}
        salonName={business.name}
        // Enough to know it is theirs: a forwarded email carries this link.
        address={choices.email && maskEmail(choices.email)}
        initial={{ reminders: choices.reminders, offers: choices.offers }}
      />
    </PublicBookingLayout>
  );
}
