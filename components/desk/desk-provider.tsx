'use client';

import { useCommandShortcut } from '@/hooks/use-command-shortcut';
import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import {
  type BookingPrefill,
  DeskContext,
  type VisitToPay,
} from './desk-context';

/*
 * All load on first use, never with the page: the dashboard's JavaScript
 * budget has no room for a booking form nobody has opened yet. React's lazy
 * rather than next/dynamic, whose loader would ship with every page; none
 * renders on the server, since they wait for someone to ask.
 */
const BookingSheet = lazy(() => import('./booking-sheet'));
const PaymentSheet = lazy(() => import('./payment-sheet'));
const CommandMenu = lazy(() => import('./command-menu'));

/**
 * The front desk, for every dashboard page: the booking sheet (#159), taking
 * payment (#267) and the ⌘K palette, opened from the calendar, Today, the
 * header, or the keyboard. None is loaded until it is first asked for, and
 * each stays mounted afterwards so it can animate closed.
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
  const [payment, setPayment] = useState<{
    open: boolean;
    visit: VisitToPay;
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
  const pay = useCallback(
    (visit: VisitToPay) =>
      setPayment(current => ({
        open: true,
        visit,
        key: (current?.key ?? 0) + 1,
      })),
    []
  );
  const search = useCallback(() => setPalette(true), []);
  const toggleSearch = useCallback(() => setPalette(open => !open), []);
  useCommandShortcut(toggleSearch);

  const desk = useMemo(() => ({ book, pay, search }), [book, pay, search]);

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
        {payment && (
          <PaymentSheet
            key={payment.key}
            businessId={businessId}
            open={payment.open}
            visit={payment.visit}
            onOpenChange={open =>
              setPayment(current => current && { ...current, open })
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
