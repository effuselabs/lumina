import type { CalendarDay } from '@/lib/services/calendar-day';
import type {
  DeskCatalogue,
  DeskClient,
  DeskSlot,
} from '@/lib/services/desk-booking';

/**
 * The booking sheet's side of `/api/businesses/[businessId]/desk` (#159).
 * Types only from the server module, so none of its code reaches the
 * browser.
 */
export type { DeskCatalogue, DeskClient, DeskSlot };

/** A failure the sheet can say as it is. */
export class DeskRequestError extends Error {
  constructor(
    readonly userMessage: string,
    readonly type?: string
  ) {
    super(userMessage);
    this.name = 'DeskRequestError';
  }
}

export async function read<T>(
  response: Response,
  fallback: string
): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    throw new DeskRequestError(
      typeof error === 'string' ? error : (error?.userMessage ?? fallback),
      typeof error === 'object' ? error?.type : undefined
    );
  }
  return body as T;
}

export const base = (businessId: string) =>
  `/api/businesses/${businessId}/desk`;

export async function fetchDeskCatalogue(
  businessId: string,
  signal?: AbortSignal
): Promise<DeskCatalogue> {
  return read(
    await fetch(base(businessId), { signal }),
    'The services couldn’t be loaded. Try again.'
  );
}

export async function fetchDeskSlots(
  businessId: string,
  query: {
    serviceIds: string[];
    date: string;
    staffId: string | null;
    anyTime: boolean;
  },
  signal?: AbortSignal
): Promise<DeskSlot[]> {
  const params = new URLSearchParams({
    serviceIds: query.serviceIds.join(','),
    date: query.date,
  });
  if (query.staffId) params.set('staffId', query.staffId);
  if (query.anyTime && query.staffId) params.set('anyTime', 'true');
  const { slots } = await read<{ slots: DeskSlot[] }>(
    await fetch(`${base(businessId)}/availability?${params}`, { signal }),
    'Times couldn’t be loaded. Try again.'
  );
  return slots;
}

export async function searchDeskClients(
  businessId: string,
  q: string,
  signal?: AbortSignal
): Promise<DeskClient[]> {
  const { clients } = await read<{ clients: DeskClient[] }>(
    await fetch(`${base(businessId)}/clients?${new URLSearchParams({ q })}`, {
      signal,
    }),
    'Search failed. Try again.'
  );
  return clients;
}

/** Whoever a visit was for, as this device may see them. */
export interface RebookedClient {
  visitId: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
}

export interface NewDeskClient {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
}

export interface DeskBooked {
  appointment: { id: string; startTime: string; confirmationNumber: string };
  client: { name: string; emailed: boolean };
  staff: { displayName: string };
}

export async function bookAtDesk(
  businessId: string,
  booking: {
    serviceIds: string[];
    staffId: string;
    startTime: string;
    anyTime: boolean;
    /** Over someone already booked then; owners and managers only. */
    over: boolean;
    client: { clientId: string } | { sameAs: string } | NewDeskClient;
    notes?: string;
    health?: string;
  }
): Promise<DeskBooked> {
  return read(
    await fetch(base(businessId), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(booking),
    }),
    'The booking did not go through. Try again.'
  );
}

/** One day of the calendar (#160), on the salon's clock. */
export async function fetchCalendarDay(
  businessId: string,
  date: string,
  signal?: AbortSignal
): Promise<CalendarDay> {
  return read(
    await fetch(`${base(businessId)}/day?${new URLSearchParams({ date })}`, {
      signal,
    }),
    'The calendar couldn’t load. Try again.'
  );
}

/** What staff do to a visit from the calendar: one action per call. */
export type VisitAction = {
  /** Seen that someone is booked then, and wants both (#274). */
  over?: boolean;
  /** Email the client that it moved or is cancelled (#226). */
  tell?: boolean;
} & (
  | { action: 'check-in' }
  | { action: 'undo-check-in' }
  | { action: 'finish' }
  | { action: 'no-show' }
  | { action: 'reopen' }
  | {
      action: 'move';
      staffId: string;
      date: string;
      time: string;
      anyTime: boolean;
    }
  | {
      action: 'change';
      staffId: string;
      services: { id: string; duration: number; price: number }[];
      anyTime: boolean;
    }
  | { action: 'cancel' }
  | {
      action: 'reinstate';
      status: 'SCHEDULED' | 'CONFIRMED';
    }
  /** They've been told: don't email about the change just made. */
  | { action: 'no-email' }
);

export async function actOnVisit(
  businessId: string,
  appointmentId: string,
  action: VisitAction
): Promise<void> {
  await read(
    await fetch(`${base(businessId)}/appointments/${appointmentId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    }),
    'That didn’t save. Try again.'
  );
}
