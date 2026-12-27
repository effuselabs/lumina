import { requireBusinessAccess } from '@/lib/auth';
import { redirect } from 'next/navigation';

/** Where a day's payments are now: Sales (#269). For an old bookmark. */
export default async function PaymentsPage(props: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  await requireBusinessAccess(businessSlug);
  redirect(`/dashboard/${businessSlug}/sales`);
}
