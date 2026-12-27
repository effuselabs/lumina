import { requireBusinessAccess } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Appointments' };

/**
 * Appointments are on the calendar. This was a page of its own from before
 * there was one (#278); the address still works, for anyone who saved it.
 */
export default async function AppointmentsPage(props: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  await requireBusinessAccess(businessSlug);
  redirect(`/dashboard/${businessSlug}/appointments/calendar`);
}
