import { ServiceMenuView } from '@/components/services/service-menu-view';
import { requireBusinessAccess } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { shelf } from '@/lib/services/product-list';
import { serviceMenu } from '@/lib/services/service-menu';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Services' };

/**
 * Services (#164): the salon's menu as a price list, by category, each
 * service with its length and price; owners and managers change it from a
 * sheet. What clients see on /book is the same list, less what's desk-only.
 */
export default async function ServicesPage(props: {
  params: Promise<{ businessSlug: string }>;
  searchParams: Promise<{ service?: string | string[] }>;
}) {
  const [{ businessSlug }, search] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  const { user, business, role } = await requireBusinessAccess(businessSlug);

  const [place, menu, products] = await Promise.all([
    prisma.business.findUnique({
      where: { id: business.id },
      select: { currency: true },
    }),
    serviceMenu(business.id),
    shelf(business.id),
  ]);
  if (!place) notFound();

  return (
    <ServiceMenuView
      businessId={business.id}
      businessSlug={businessSlug}
      businessName={business.name}
      role={role}
      userName={user.name || user.email || 'User'}
      currency={place.currency}
      managing={role === 'OWNER' || role === 'MANAGER'}
      menu={menu}
      products={products}
      // Opened from the ⌘K palette (#105).
      openServiceId={typeof search.service === 'string' ? search.service : null}
    />
  );
}
