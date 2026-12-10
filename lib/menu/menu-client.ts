import type { MenuService, ServiceInput } from '@/lib/services/service-menu';

/**
 * The Services screen's side of `/api/businesses/[businessId]/services`
 * (#164). Types only from the server module, so none of its code reaches
 * the browser.
 */
export type { MenuService, ServiceInput };

export class MenuRequestError extends Error {
  constructor(
    readonly userMessage: string,
    readonly field: string | null = null
  ) {
    super(userMessage);
    this.name = 'MenuRequestError';
  }
}

const OFFLINE = 'That didn’t save. Check the connection and try again.';

/** Adds a service, or changes one when given its id. */
export async function saveMenuService(
  businessId: string,
  service: ServiceInput,
  serviceId?: string
): Promise<void> {
  const base = `/api/businesses/${businessId}/services`;
  let response: Response;
  try {
    response = await fetch(serviceId ? `${base}/${serviceId}` : base, {
      method: serviceId ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(service),
    });
  } catch {
    throw new MenuRequestError(OFFLINE);
  }
  if (response.ok) return;
  const body = await response.json().catch(() => null);
  throw new MenuRequestError(
    typeof body?.error === 'string' ? body.error : OFFLINE,
    typeof body?.field === 'string' ? body.field : null
  );
}
