import { csrfHeader, fetchPublicBookingCSRFToken } from './csrf-token';

/**
 * The booking page's calls to the public booking API, with the wire format
 * modelled honestly: instants cross JSON as ISO strings and are revived here,
 * once, so nothing downstream calls `.getTime()` on a string. That mistake
 * crashed this flow four times before (booking-confirmation-step.tsx).
 */

export interface Slot {
  startTime: Date;
  endTime: Date;
  staffId: string;
  staffName: string;
  totalDuration: number;
  totalPrice: number;
}

export interface Availability {
  slots: Slot[];
  /** Other times, sent only when the day asked for has none. */
  alternatives: Slot[];
  /** `YYYY-MM-DD`: the next day with times, when this one has none. */
  nextAvailableDate: string | null;
}

/** A failure with something to say to the client. */
export class BookingRequestError extends Error {
  constructor(
    readonly type: string,
    readonly userMessage: string,
    /** When the price has changed: what the visit costs now. */
    readonly price?: number
  ) {
    super(userMessage);
    this.name = 'BookingRequestError';
  }

  /** Someone else took the time while this client was typing. */
  get timeTaken(): boolean {
    return this.type === 'SLOT_UNAVAILABLE' || this.type === 'BOOKING_CONFLICT';
  }
}

interface WireSlot {
  startTime: string;
  endTime: string;
  staffId: string;
  staffName: string;
  totalDuration: number;
  totalPrice: number | string;
}

const revive = (slot: WireSlot): Slot => ({
  startTime: new Date(slot.startTime),
  endTime: new Date(slot.endTime),
  staffId: slot.staffId,
  staffName: slot.staffName,
  totalDuration: slot.totalDuration,
  totalPrice: Number(slot.totalPrice),
});

export async function readJson<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error =
      body && typeof body === 'object' && 'error' in body
        ? (body.error as {
            type?: string;
            userMessage?: string;
            price?: number;
          })
        : {};
    throw new BookingRequestError(
      error.type ?? 'SYSTEM_ERROR',
      error.userMessage ??
        (response.status === 429
          ? 'Too many tries in a row. Wait a minute, then try again.'
          : 'Something went wrong on our side. Try again in a moment.'),
      error.price
    );
  }
  return body as T;
}

export async function fetchAvailability(
  businessId: string,
  query: {
    serviceIds: string[];
    duration: number;
    date: string;
    staffId: string | null;
  },
  signal?: AbortSignal
): Promise<Availability> {
  const params = new URLSearchParams({
    serviceIds: query.serviceIds.join(','),
    date: query.date,
    duration: String(query.duration),
  });
  if (query.staffId) params.set('staffId', query.staffId);
  const response = await fetch(
    `/api/public/booking/${businessId}/availability?${params}`,
    { signal }
  );
  const data = await readJson<{
    availableSlots?: WireSlot[];
    alternatives?: WireSlot[];
    nextAvailableDate?: string | null;
  }>(response);
  return {
    slots: (data.availableSlots ?? []).map(revive),
    alternatives: (data.alternatives ?? []).map(revive),
    nextAvailableDate: data.nextAvailableDate ?? null,
  };
}

export interface BookingRequest {
  serviceIds: string[];
  slot: Slot;
  client: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    notes?: string;
    health?: string;
    marketingOptIn: boolean;
  };
}

export interface Booked {
  confirmationNumber: string;
  start: Date;
  end: Date;
  staffName: string;
  services: { id: string; name: string; price: number }[];
  totalPrice: number;
  email: string;
  /** False when the confirmation email could not be sent. */
  confirmationSent: boolean;
  /** Where they can move or cancel it, while the salon still allows that. */
  managePath?: string;
}

export async function bookAppointment(
  businessId: string,
  request: BookingRequest
): Promise<Booked> {
  // A fresh token each time: they expire after an hour, and a client can
  // linger on their details for longer than that.
  const token = await fetchPublicBookingCSRFToken(businessId).catch(() => {
    throw new BookingRequestError(
      'SYSTEM_ERROR',
      'We couldn’t reach the salon’s booking system. Check your connection and try again.'
    );
  });
  const { slot } = request;
  const response = await fetch(`/api/public/booking/${businessId}/book`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...csrfHeader(token) },
    body: JSON.stringify({
      services: request.serviceIds,
      timeSlot: {
        startTime: slot.startTime.toISOString(),
        endTime: slot.endTime.toISOString(),
        staffId: slot.staffId,
        totalDuration: slot.totalDuration,
        totalPrice: slot.totalPrice,
      },
      client: request.client,
    }),
  });
  const { appointment, confirmationSent, managePath } = await readJson<{
    appointment: {
      confirmationNumber: string;
      dateTime: string;
      totalDuration: number;
      totalPrice: number | string;
      staff: { displayName: string };
      services: { id: string; name: string; price: number | string }[];
      client: { email: string };
    };
    confirmationSent: boolean;
    managePath?: string;
  }>(response);
  const start = new Date(appointment.dateTime);
  return {
    confirmationNumber: appointment.confirmationNumber,
    start,
    end: new Date(start.getTime() + appointment.totalDuration * 60_000),
    staffName: appointment.staff.displayName,
    services: appointment.services.map(service => ({
      id: service.id,
      name: service.name,
      price: Number(service.price),
    })),
    totalPrice: Number(appointment.totalPrice),
    email: appointment.client.email,
    confirmationSent,
    managePath,
  };
}
