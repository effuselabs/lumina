'use client';

import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { ScissorsDrawing } from '@/components/illustrations/hairline';
import { Button } from '@/components/ui/button';
import { formatDuration, formatMoney } from '@/lib/booking/booking-format';
import { menuSections } from '@/lib/menu/menu-sections';
import type { ShelfProduct } from '@/lib/services/product-list';
import type { MenuService, ServiceMenu } from '@/lib/services/service-menu';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
// Part of the page, not loaded later: every lazy chunk adds its name to the
// runtime every page ships, /book's included, and /book has no room (#218).
import { ProductSection } from './product-section';
import ServiceSheet, { type ServiceOpening } from './service-sheet';

/** What's worth knowing about a service besides its price and length. */
function notes(service: MenuService, stylists: number): string[] {
  return [
    service.description,
    service.isActive && !service.isOnline ? 'Booked at the desk only' : null,
    service.isActive && service.staffIds.length === 0
      ? 'No one does this yet, so it can’t be booked'
      : null,
    service.isActive &&
    service.staffIds.length > 0 &&
    service.staffIds.length < stylists
      ? `${service.staffIds.length} of ${stylists} stylists`
      : null,
  ].filter((note): note is string => Boolean(note));
}

/**
 * The menu (#164), set like the price list by the till: each category a
 * column of services, name to price joined by a dotted leader, the length
 * beside the price. Owners and managers open a service to change it.
 */
export function ServiceMenuView({
  businessId,
  businessSlug,
  businessName,
  role,
  userName,
  currency,
  managing,
  menu,
  products,
  openServiceId,
}: {
  businessId: string;
  businessSlug: string;
  businessName: string;
  role: string;
  userName: string;
  currency: string;
  managing: boolean;
  menu: ServiceMenu;
  products: ShelfProduct[];
  /** A service to open on arrival, when the palette sent someone here. */
  openServiceId: string | null;
}) {
  const router = useRouter();
  const [opening, setOpening] = useState<ServiceOpening | null>(null);
  const [sheetWanted, setSheetWanted] = useState(false);
  const sections = useMemo(() => menuSections(menu.services), [menu.services]);
  const categories = useMemo(
    () =>
      [
        ...new Set(
          menu.services.flatMap(service =>
            service.category ? [service.category] : []
          )
        ),
      ].sort((a, b) => a.localeCompare(b)),
    [menu.services]
  );

  const open = (next: ServiceOpening) => {
    setSheetWanted(true);
    setOpening(next);
  };

  useEffect(() => {
    const service = menu.services.find(each => each.id === openServiceId);
    if (!managing || !service) return;
    setSheetWanted(true);
    setOpening({ kind: 'edit', service });
    // Only when the address names another service.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openServiceId]);

  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={userName}
      businessName={businessName}
    >
      <div className="mx-auto max-w-3xl">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-ink-muted text-sm">{businessName}</p>
            <h1 className="font-display text-ink-strong text-3xl leading-tight font-normal">
              Services
            </h1>
          </div>
          {managing && (
            <Button onClick={() => open({ kind: 'new' })}>
              <Plus className="size-4" aria-hidden="true" />
              Add a service
            </Button>
          )}
        </header>

        {sections.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <ScissorsDrawing className="text-ink-strong mb-4" />
            <p className="text-ink-strong font-medium">
              Nothing on the menu yet
            </p>
            <p className="text-ink-soft mt-1 max-w-sm text-sm">
              {managing
                ? 'Add what you offer, with its price and how long it takes. Clients book from this list.'
                : 'The owner adds services here. Clients book from this list.'}
            </p>
          </div>
        ) : (
          sections.map(section => (
            <section
              key={section.title}
              aria-labelledby={`menu-${section.title}`}
              className="mb-12"
              data-menu-section={section.title}
            >
              <h2
                id={`menu-${section.title}`}
                className="text-ink-strong border-line mb-1 border-b pb-2 text-lg font-semibold"
              >
                {section.title}
              </h2>
              {section.off && (
                <p className="text-ink-soft mt-2 mb-2 text-sm">
                  Kept for the visits that had them. Clients and the desk can’t
                  book these.
                </p>
              )}
              <ul>
                {section.services.map(service => {
                  const lines = notes(service, menu.stylists.length);
                  const body = (
                    <>
                      <span className="flex items-baseline gap-3">
                        <span className="text-ink-strong font-medium">
                          {service.name}
                        </span>
                        <span
                          aria-hidden="true"
                          className="border-line min-w-6 flex-1 translate-y-[-0.25em] border-b border-dotted"
                        />
                        <span className="text-ink-soft shrink-0 text-sm tabular-nums">
                          {formatDuration(service.duration)}
                        </span>
                        <span className="text-ink-strong w-16 shrink-0 text-right tabular-nums">
                          {formatMoney(service.price, currency)}
                        </span>
                      </span>
                      {lines.length > 0 && (
                        <span className="text-ink-soft mt-0.5 block pr-28 text-sm">
                          {lines.join('. ')}
                        </span>
                      )}
                    </>
                  );
                  return (
                    <li key={service.id} data-service={service.name}>
                      {managing ? (
                        <button
                          type="button"
                          onClick={() => open({ kind: 'edit', service })}
                          className="hover:bg-surface-sunken focus-visible:outline-focus block w-full px-1 py-3 text-left transition-colors duration-(--duration-fast) focus-visible:outline-2"
                        >
                          {body}
                        </button>
                      ) : (
                        <div className="px-1 py-3">{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
        <ProductSection
          businessId={businessId}
          currency={currency}
          managing={managing}
          products={products}
        />
      </div>

      {sheetWanted && (
        <ServiceSheet
          businessId={businessId}
          currency={currency}
          categories={categories}
          stylists={menu.stylists}
          opening={opening}
          onClose={() => setOpening(null)}
          onSaved={() => {
            setOpening(null);
            router.refresh();
          }}
        />
      )}
    </DashboardLayout>
  );
}
