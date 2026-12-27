import { ClientBookView } from '@/components/clients/client-book-view';
import { requireBusinessAccess } from '@/lib/auth';
import { requestDevice } from '@/lib/device/device-cookies';
import { privateClients } from '@/lib/device/private-view';
import { prisma } from '@/lib/prisma';
import { clientBook } from '@/lib/services/client-book';
import { notFound } from 'next/navigation';

export const metadata = { title: 'Clients' };

/**
 * Clients (#164): the salon's client book, A to Z by first name, searched
 * from the address (`?q=`) so a search is a page the server draws. A shared
 * front-desk device gets first names and initials (#163).
 */
export default async function ClientsPage(props: {
  params: Promise<{ businessSlug: string }>;
  searchParams: Promise<{ q?: string | string[]; client?: string | string[] }>;
}) {
  const [{ businessSlug }, search] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  const { user, business, role } = await requireBusinessAccess(businessSlug);
  const query = (typeof search.q === 'string' ? search.q : '')
    .trim()
    .slice(0, 80);

  const [place, device, page] = await Promise.all([
    prisma.business.findUnique({
      where: { id: business.id },
      select: { timezone: true, currency: true },
    }),
    requestDevice(),
    clientBook(business.id, { query }),
  ]);
  if (!place) notFound();

  return (
    <ClientBookView
      businessId={business.id}
      businessSlug={businessSlug}
      businessName={business.name}
      role={role}
      userName={user.name || user.email || 'User'}
      timezone={place.timezone}
      currency={place.currency}
      now={new Date().toISOString()}
      query={query}
      total={page.total}
      clients={device.shared ? privateClients(page.clients) : page.clients}
      // Opened from the ⌘K palette (#105).
      openClientId={typeof search.client === 'string' ? search.client : null}
    />
  );
}
