import type { TaxInput } from '@/lib/services/taxes';
import { SettingsRequestError } from './settings-client';

/** The Taxes section's side of `/api/businesses/[businessId]/taxes` (#268). */
export type { TaxInput };

async function send(url: string, init: RequestInit): Promise<void> {
  const offline = 'That didn’t save. Check the connection and try again.';
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new SettingsRequestError(offline);
  }
  if (response.ok) return;
  const body = await response.json().catch(() => null);
  throw new SettingsRequestError(
    typeof body?.error === 'string' ? body.error : offline
  );
}

export function saveTax(
  businessId: string,
  tax: TaxInput,
  taxId?: string
): Promise<void> {
  const base = `/api/businesses/${businessId}/taxes`;
  return send(taxId ? `${base}/${taxId}` : base, {
    method: taxId ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(tax),
  });
}

export function deleteTax(businessId: string, taxId: string): Promise<void> {
  return send(`/api/businesses/${businessId}/taxes/${taxId}`, {
    method: 'DELETE',
  });
}
