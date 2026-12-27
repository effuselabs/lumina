import { ClientImport } from '@/components/clients/client-import';
import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { requireBusinessAccess } from '@/lib/auth';
import { requestDevice } from '@/lib/device/device-cookies';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Bring in a client list' };

/** Bringing a client list in from another system (#248). */
export default async function ClientImportPage(props: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  const { user, business, role } = await requireBusinessAccess(businessSlug, [
    'OWNER',
    'MANAGER',
  ]);
  const clients = `/dashboard/${businessSlug}/clients`;
  // A shared device has no list on it, and shows no whole names (#163).
  if ((await requestDevice()).shared) redirect(clients);

  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={user.name || user.email || 'User'}
      businessName={business.name}
    >
      <ClientImport businessId={business.id} clientsHref={clients} />
    </DashboardLayout>
  );
}
