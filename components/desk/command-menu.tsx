'use client';

import { useDevicePreferences } from '@/components/device/device-context';
import { navigationFor } from '@/components/dashboard/navigation';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import type { SearchResults } from '@/lib/services/dashboard-search';
import {
  CalendarDays,
  CalendarPlus,
  Scissors,
  User,
  UserRound,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const NONE: SearchResults = {
  clients: [],
  visits: [],
  services: [],
  staff: [],
};

/** What was typed, searched across the salon a moment after typing stops. */
function useSearch(businessId: string, typed: string): SearchResults {
  const [results, setResults] = useState(NONE);
  useEffect(() => {
    const query = typed.trim();
    if (query.length < 2) {
      setResults(NONE);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(
        `/api/businesses/${businessId}/search?${new URLSearchParams({ q: query })}`,
        { signal: controller.signal }
      )
        .then(response => (response.ok ? response.json() : NONE))
        .then((found: SearchResults) => setResults(found))
        .catch(() => {});
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [businessId, typed]);
  return results;
}

/**
 * The ⌘K palette in the dashboard: book an appointment, go to a page, or
 * find a client, a visit, a service or a stylist (#105). It is Lit, not
 * glass (docs/visual-language.md), and opens from the header's Search button
 * as well as the keyboard, since front desks are touch screens.
 */
export default function CommandMenu({
  businessId,
  businessSlug,
  role,
  open,
  onOpenChange,
  onBook,
}: {
  businessId: string;
  businessSlug: string;
  role: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBook: () => void;
}) {
  const router = useRouter();
  const { shared } = useDevicePreferences();
  const pages = navigationFor(businessSlug, role, shared);
  const [typed, setTyped] = useState('');
  const found = useSearch(businessId, typed);
  const base = `/dashboard/${businessSlug}`;

  const go = (href: string) => {
    onOpenChange(false);
    setTyped('');
    router.push(href);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder="Find a client, service or stylist, or go to a page"
        value={typed}
        onValueChange={setTyped}
      />
      <CommandList>
        <CommandEmpty>Nothing matches that.</CommandEmpty>
        {/* Found by the server, so never filtered out again here. */}
        {found.clients.length > 0 && (
          <CommandGroup heading="Clients" forceMount>
            {found.clients.map(client => (
              <CommandItem
                key={client.id}
                value={`client ${client.id}`}
                forceMount
                onSelect={() =>
                  go(
                    `${base}/clients?${new URLSearchParams({
                      q: `${client.firstName} ${client.lastName}`.trim(),
                      client: client.id,
                    })}`
                  )
                }
              >
                <UserRound aria-hidden="true" />
                {client.firstName} {client.lastName}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {found.visits.length > 0 && (
          <CommandGroup heading="Appointments" forceMount>
            {found.visits.map(visit => (
              <CommandItem
                key={visit.id}
                value={`visit ${visit.id}`}
                forceMount
                onSelect={() =>
                  go(`${base}/appointments/calendar?date=${visit.date}`)
                }
              >
                <CalendarDays aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate">
                    {visit.firstName} {visit.lastName}, {visit.when}
                  </span>
                  <span className="text-ink-soft block truncate text-xs">
                    {[visit.services.join(', '), `with ${visit.stylist}`]
                      .filter(Boolean)
                      .join(' ')}
                  </span>
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {found.services.length > 0 && (
          <CommandGroup heading="Services" forceMount>
            {found.services.map(service => (
              <CommandItem
                key={service.id}
                value={`service ${service.id}`}
                forceMount
                onSelect={() => go(`${base}/services?service=${service.id}`)}
              >
                <Scissors aria-hidden="true" />
                {service.name}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {found.staff.length > 0 && (
          <CommandGroup heading="Staff" forceMount>
            {found.staff.map(stylist => (
              <CommandItem
                key={stylist.id}
                value={`stylist ${stylist.id}`}
                forceMount
                onSelect={() => go(`${base}/staff?stylist=${stylist.id}`)}
              >
                <User aria-hidden="true" />
                {stylist.name}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Actions">
          <CommandItem
            value="New appointment book booking phone walk-in"
            onSelect={onBook}
          >
            <CalendarPlus aria-hidden="true" />
            New appointment
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Go to">
          {pages.map(page => (
            <CommandItem
              key={page.id}
              value={page.label}
              onSelect={() => go(page.href)}
            >
              <page.icon aria-hidden="true" />
              {page.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
