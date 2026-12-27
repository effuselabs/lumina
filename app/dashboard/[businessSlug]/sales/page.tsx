import { SalesDayView } from '@/components/sales/sales-day-view';
import { requireBusinessAccess } from '@/lib/auth';
import { requestDevice } from '@/lib/device/device-cookies';
import { salesDay } from '@/lib/services/till';
import { redirect } from 'next/navigation';

export const metadata = { title: 'Sales' };

/**
 * A day's sales, and closing the till (#269). For owners and managers, and
 * never on a shared front-desk device, like every other view of the salon's
 * takings (#163).
 */
export default async function SalesPage(props: {
  params: Promise<{ businessSlug: string }>;
  searchParams: Promise<{ date?: string | string[] }>;
}) {
  const [{ businessSlug }, { date }] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  const { user, business, role } = await requireBusinessAccess(businessSlug, [
    'OWNER',
    'MANAGER',
  ]);
  if ((await requestDevice()).shared) redirect(`/dashboard/${businessSlug}`);

  return (
    <SalesDayView
      businessId={business.id}
      businessSlug={businessSlug}
      businessName={business.name}
      role={role}
      userName={user.name || user.email || 'User'}
      day={await salesDay(business.id, date)}
    />
  );
}
