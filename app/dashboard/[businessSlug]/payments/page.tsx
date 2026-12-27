import { requireBusinessAccess } from '@/lib/auth';
import { redirect } from 'next/navigation';

/**
 * There is no payments screen until a visit can be paid for at the desk: the
 * old one could only show an error. An old bookmark lands on Today.
 */
export default async function PaymentsPage(props: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  await requireBusinessAccess(businessSlug);
  redirect(`/dashboard/${businessSlug}`);
}
