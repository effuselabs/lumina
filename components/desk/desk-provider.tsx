'use client';

import { useCommandShortcut } from '@/hooks/use-command-shortcut';
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { type BookingPrefill, DeskContext } from './desk-context';

/*
 * Both load on first use, never with the page: the dashboard's JavaScript
 * budget has no room for a booking form nobody has opened yet. React's lazy
 * rather than next/dynamic, whose loader would ship with every page; neither
 * renders on the server, since both wait for someone to ask.
 */
const BookingSheet = lazy(() => import('./booking-sheet'));
const CommandMenu = lazy(() => import('./command-menu'));

/**
 * The front desk, for every dashboard page: the booking sheet (#159) and the
 * ⌘K palette, opened from the calendar, Today, the header, or the keyboard.
 * Neither is loaded until it is first asked for, and each stays mounted
 * afterwards so it can animate closed.
 */
export function DeskProvider({
  businessId,
  businessSlug,
  role,
  children,
}: {
  businessId: string;
  businessSlug: string;
  role: string;
  children: React.ReactNode;
}) {
  const [sheet, setSheet] = useState<{
    open: boolean;
    prefill?: BookingPrefill;
    /** Starts the sheet afresh each time it opens. */
    key: number;
  } | null>(null);
  const [palette, setPalette] = useState<boolean | null>(null);

  const book = useCallback(
    (prefill?: BookingPrefill) =>
      setSheet(current => ({
        open: true,
        prefill,
        key: (current?.key ?? 0) + 1,
      })),
    []
  );
  const search = useCallback(() => setPalette(true), []);
  const toggleSearch = useCallback(() => setPalette(open => !open), []);
  useCommandShortcut(toggleSearch);

  const desk = useMemo(() => ({ book, search }), [book, search]);

  return (
    <DeskContext.Provider value={desk}>
      {children}
      <Suspense fallback={null}>
        {sheet && (
          <BookingSheet
            key={sheet.key}
            businessId={businessId}
            open={sheet.open}
            prefill={sheet.prefill}
            onOpenChange={open =>
              setSheet(current => current && { ...current, open })
            }
          />
        )}
        {palette !== null && (
          <CommandMenu
            businessId={businessId}
            businessSlug={businessSlug}
            role={role}
            open={palette}
            onOpenChange={setPalette}
            onBook={() => {
              setPalette(false);
              book();
            }}
          />
        )}
      </Suspense>
    </DeskContext.Provider>
  );
}
