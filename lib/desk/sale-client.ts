import type {
  CorrectSale,
  SaleRecord,
  TakeSale,
  VisitMoney,
} from '@/lib/services/sales';
import { base, read } from './desk-client';

/**
 * The payment sheet's side of taking payment (#267). Types only from the
 * server module, so none of its code reaches the browser.
 */
export type { CorrectSale, SaleRecord, TakeSale, VisitMoney };

const NOT_SAVED = 'That didn’t save. Try again.';

const send = (method: 'POST' | 'PATCH', body: TakeSale | CorrectSale) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const saleOf = (businessId: string, appointmentId: string) =>
  `${base(businessId)}/appointments/${appointmentId}/sale`;

export async function fetchVisitMoney(
  businessId: string,
  appointmentId: string,
  signal?: AbortSignal
): Promise<VisitMoney> {
  return read(
    await fetch(saleOf(businessId, appointmentId), { signal }),
    'This visit couldn’t be loaded. Try again.'
  );
}

export async function takePayment(
  businessId: string,
  appointmentId: string,
  sale: TakeSale
): Promise<{ number: number }> {
  return read(
    await fetch(saleOf(businessId, appointmentId), send('POST', sale)),
    NOT_SAVED
  );
}

export async function correctSale(
  businessId: string,
  saleId: string,
  correction: CorrectSale
): Promise<void> {
  await read(
    await fetch(
      `/api/businesses/${businessId}/sales/${saleId}`,
      send('PATCH', correction)
    ),
    NOT_SAVED
  );
}

/** To the address given when they booked, or another one they ask for. */
export async function emailReceipt(
  businessId: string,
  saleId: string,
  to: string | undefined
): Promise<void> {
  await read(
    await fetch(`/api/businesses/${businessId}/sales/${saleId}/receipt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to }),
    }),
    'The receipt didn’t send. Try again.'
  );
}
