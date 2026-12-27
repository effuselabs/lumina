'use client';

import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { usePrivacy } from '@/components/device/use-privacy';
import { ChairDrawing } from '@/components/illustrations/hairline';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  byLetter,
  displayPhone,
  visitWhen,
  visitsLine,
} from '@/lib/clients/client-lines';
import { ClientRequestError, fetchClients } from '@/lib/clients/clients-client';
import type { ClientRow } from '@/lib/services/client-book';
import { cn } from '@/lib/utils';
import { Search, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
// Part of the page, not loaded later: every lazy chunk adds its name to the
// runtime every page ships, /book's included, and /book has no room (#218).
import ClientSheet, { type SheetOpening } from './client-sheet';

const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;

/**
 * The client book (#164): A to Z by first name, the letter in a gutter like
 * the tabs of a card box, each client a line with how often and when they
 * were last in, and when they're next due. Typing searches; a line opens
 * the client.
 */
export function ClientBookView({
  businessId,
  businessSlug,
  businessName,
  role,
  userName,
  timezone,
  currency,
  now,
  query,
  total,
  clients,
  openClientId,
}: {
  businessId: string;
  businessSlug: string;
  businessName: string;
  role: string;
  userName: string;
  timezone: string;
  currency: string;
  /** When the server drew the page, as ISO. */
  now: string;
  query: string;
  total: number;
  clients: ClientRow[];
  /** A client to open on arrival, when the palette sent someone here. */
  openClientId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const privacy = usePrivacy();
  const [typed, setTyped] = useState(query);
  const [searching, startSearch] = useTransition();
  const [more, setMore] = useState<ClientRow[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [opening, setOpening] = useState<SheetOpening | null>(null);
  const [sheetWanted, setSheetWanted] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => {
    if (!openClientId) return;
    setSheetWanted(true);
    setOpening({ kind: 'card', clientId: openClientId });
  }, [openClientId]);

  // A new page from the server starts the list again.
  useEffect(() => {
    setMore([]);
    setMoreError(null);
  }, [clients]);

  // The address follows what's typed, a moment after typing stops.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const wanted = typed.trim();
    if (wanted === query) return;
    const timer = window.setTimeout(() => {
      startSearch(() => {
        router.replace(
          wanted ? `${pathname}?q=${encodeURIComponent(wanted)}` : pathname,
          { scroll: false }
        );
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [typed, query, pathname, router]);

  const rows = useMemo(() => [...clients, ...more], [clients, more]);
  const groups = useMemo(() => byLetter(rows), [rows]);
  const drawnAt = useMemo(() => new Date(now), [now]);
  const canImport = role !== 'STAFF' && !privacy.shared;
  const left = total - rows.length;

  const open = (next: SheetOpening) => {
    setSheetWanted(true);
    setOpening(next);
  };

  const showMore = async () => {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await fetchClients(businessId, query, rows.length);
      setMore(current => [...current, ...page.clients]);
    } catch (error) {
      setMoreError(
        error instanceof ClientRequestError
          ? error.userMessage
          : 'Those didn’t load. Try again.'
      );
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={userName}
      businessName={businessName}
    >
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-ink-muted text-sm">{businessName}</p>
            <h1 className="font-display text-ink-strong text-3xl leading-tight font-normal">
              Clients
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {canImport && (
              <Button asChild variant="outline">
                <Link href={`${pathname}/import`}>Bring in a list</Link>
              </Button>
            )}
            <Button onClick={() => open({ kind: 'new', typed: '' })}>
              <UserPlus className="size-4" aria-hidden="true" />
              Add a client
            </Button>
          </div>
        </header>

        {total === 0 && !query ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <ChairDrawing className="text-ink-strong mb-4" />
            <p className="text-ink-strong font-medium">No clients yet</p>
            <p className="text-ink-soft mt-1 max-w-sm text-sm">
              Clients join the book when they book online or you book them in.
              {canImport
                ? 'Coming from another system? Bring its list in.'
                : 'You can add someone now too.'}
            </p>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="relative min-w-0 flex-1 basis-64">
                <label htmlFor="client-search" className="sr-only">
                  Find a client by name, phone or email
                </label>
                <Search
                  className="text-ink-muted pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <Input
                  id="client-search"
                  type="search"
                  value={typed}
                  onChange={event => setTyped(event.target.value)}
                  placeholder="Name, phone or email"
                  autoComplete="off"
                  className="pl-9"
                />
              </div>
              <p
                className="text-ink-soft text-sm tabular-nums"
                role="status"
                aria-live="polite"
              >
                {query
                  ? total === 0
                    ? 'No match'
                    : `${plural(total, 'match', 'matches')}`
                  : plural(total, 'client', 'clients')}
              </p>
            </div>

            {rows.length === 0 ? (
              <div className="border-line rounded-lg border border-dashed px-6 py-10 text-center">
                <p className="text-ink-strong font-medium">
                  No one matches “{query}”
                </p>
                <p className="text-ink-soft mt-1 text-sm">
                  Check the spelling, or try their phone number.
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => open({ kind: 'new', typed: query })}
                >
                  Add “{query}” as a client
                </Button>
              </div>
            ) : (
              <div
                className={cn(
                  'transition-opacity duration-(--duration-fast)',
                  searching && 'opacity-60'
                )}
                aria-busy={searching}
              >
                {groups.map(group => (
                  <section
                    key={group.letter}
                    aria-labelledby={`letter-${group.letter}`}
                    className="border-line grid grid-cols-1 border-t sm:grid-cols-[3.5rem_1fr]"
                  >
                    <h2
                      id={`letter-${group.letter}`}
                      className="text-ink-muted pt-3.5 text-xl leading-none font-semibold"
                    >
                      {group.letter}
                    </h2>
                    <ul className="divide-line divide-y">
                      {group.rows.map(client => (
                        <li key={client.id} data-client={client.id}>
                          <button
                            type="button"
                            onClick={() =>
                              open({ kind: 'card', clientId: client.id })
                            }
                            className="hover:bg-surface-sunken focus-visible:outline-focus flex w-full flex-wrap items-baseline gap-x-6 gap-y-1 px-1 py-3 text-left transition-colors duration-(--duration-fast) focus-visible:outline-2 sm:flex-nowrap"
                          >
                            <span className="min-w-0 flex-1 basis-full sm:basis-auto">
                              <span className="text-ink-strong block truncate font-medium">
                                {client.firstName} {client.lastName}
                              </span>
                              <span
                                className="text-ink-soft block text-sm"
                                data-visits
                              >
                                {visitsLine(client, timezone, drawnAt)}
                              </span>
                            </span>
                            {client.phone && (
                              <span className="text-ink-soft hidden w-32 shrink-0 text-sm tabular-nums md:block">
                                {privacy.phone(displayPhone(client.phone))}
                              </span>
                            )}
                            {client.nextVisit && (
                              <span
                                className="w-full shrink-0 text-sm sm:w-44 sm:text-right"
                                data-next
                              >
                                <span className="sr-only">Next visit </span>
                                <span className="text-ink">
                                  {visitWhen(client.nextVisit.at, timezone)}
                                </span>
                                <span className="text-ink-soft">
                                  {' '}
                                  with {client.nextVisit.stylist}
                                </span>
                              </span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}

                {left > 0 && (
                  <div className="border-line flex flex-col items-center gap-2 border-t pt-6">
                    <Button
                      variant="outline"
                      onClick={showMore}
                      disabled={loadingMore}
                    >
                      {loadingMore
                        ? 'Loading…'
                        : `Show more (${left.toLocaleString('en-US')} to go)`}
                    </Button>
                    {moreError && (
                      <p className="text-ink-error text-sm" role="alert">
                        {moreError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {sheetWanted && (
        <ClientSheet
          businessId={businessId}
          timezone={timezone}
          currency={currency}
          role={role}
          opening={opening}
          onOpen={setOpening}
          onClose={() => setOpening(null)}
          onSaved={() => router.refresh()}
        />
      )}
    </DashboardLayout>
  );
}
