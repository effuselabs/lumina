import type { ImportField } from '@/lib/clients/import-columns';
import type { ClientImportPlan } from '@/lib/services/client-import';
import type { ClientBookPage, ClientCard } from '@/lib/services/client-book';
import type { ClientDetailsInput } from '@/lib/services/client-details';

/**
 * The client book's side of `/api/businesses/[businessId]/clients` (#164).
 * Types only from the server modules, so none of their code reaches the
 * browser.
 */
export type {
  ClientBookPage,
  ClientCard,
  ClientDetailsInput,
  ClientImportPlan,
};

/** A failure the sheet can say as it is, by the field it is about. */
export class ClientRequestError extends Error {
  constructor(
    readonly userMessage: string,
    readonly field: string | null = null,
    /** The client who already has that phone or email. */
    readonly existingId: string | null = null
  ) {
    super(userMessage);
    this.name = 'ClientRequestError';
  }
}

const OFFLINE = 'That didn’t go through. Check the connection and try again.';
const base = (businessId: string) => `/api/businesses/${businessId}/clients`;

async function send(url: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new ClientRequestError(OFFLINE);
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  return read<T>(await send(url, init));
}

async function read<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ClientRequestError(
      typeof body?.error === 'string' ? body.error : OFFLINE,
      typeof body?.field === 'string' ? body.field : null,
      typeof body?.existingId === 'string' ? body.existingId : null
    );
  }
  return body as T;
}

export function fetchClients(
  businessId: string,
  query: string,
  shown: number
): Promise<ClientBookPage> {
  const params = new URLSearchParams({ shown: String(shown) });
  if (query) params.set('q', query);
  return call(`${base(businessId)}?${params}`);
}

export function fetchClientCard(
  businessId: string,
  clientId: string
): Promise<ClientCard> {
  return call(`${base(businessId)}/${clientId}`);
}

/**
 * What bringing this file in would do (#248), and with `confirm`, does it:
 * `added` is how many came in, null when only asked.
 */
export function importClientList(
  businessId: string,
  body: {
    file: string;
    columns?: (ImportField | null)[];
    confirm?: boolean;
  }
): Promise<{ plan: ClientImportPlan; added: number | null }> {
  return call(`${base(businessId)}/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** What the salon has on one client, as a zip of spreadsheets (#71). */
export async function downloadClient(
  businessId: string,
  clientId: string
): Promise<Blob> {
  const response = await send(`${base(businessId)}/${clientId}/export`, {
    method: 'POST',
  });
  if (!response.ok) await read(response);
  return response.blob();
}

/** Deletes a client and everything about them (#71). */
export async function deleteClient(
  businessId: string,
  clientId: string
): Promise<void> {
  await call(`${base(businessId)}/${clientId}`, { method: 'DELETE' });
}

/** Adds a client, or changes one when given their id; answers the id. */
export async function saveClient(
  businessId: string,
  details: ClientDetailsInput,
  clientId?: string
): Promise<string> {
  const saved = await call<{ id: string }>(
    clientId ? `${base(businessId)}/${clientId}` : base(businessId),
    {
      method: clientId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(details),
    }
  );
  return saved.id;
}
