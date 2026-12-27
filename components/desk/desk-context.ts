'use client';

import type { DeskClient, RebookedClient } from '@/lib/desk/desk-client';
import { createContext, useContext } from 'react';

/**
 * The front desk's actions (#159), apart from the provider that holds them,
 * so a page that only opens the sheet ships a context and nothing else.
 */

/** Where the sheet should start, when it opens from a place on the calendar. */
export interface BookingPrefill {
  /** An instant, as ISO. */
  startTime?: string;
  staffId?: string;
  client?: DeskClient;
  /** Rebooking (#160): whoever this visit was for, and the same services. */
  again?: RebookedClient;
  serviceIds?: string[];
}

/** The visit a payment is for, as the sheet's heading says it. */
export interface VisitToPay {
  id: string;
  clientName: string;
}

export interface Desk {
  /** Open the booking sheet. */
  book: (prefill?: BookingPrefill) => void;
  /** Take payment for a visit that is done, or see its sale (#267). */
  pay: (visit: VisitToPay) => void;
  /** Open the ⌘K palette. */
  search: () => void;
}

export const DeskContext = createContext<Desk | null>(null);

/** The front desk's actions, from anywhere in the dashboard. */
export function useDesk(): Desk {
  const desk = useContext(DeskContext);
  if (!desk) throw new Error('useDesk needs a DeskProvider above it');
  return desk;
}

/** The same, or null where there is no desk (the shell outside a salon). */
export function useOptionalDesk(): Desk | null {
  return useContext(DeskContext);
}
