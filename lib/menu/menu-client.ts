import type { ProductInput } from '@/lib/services/product-list';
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

/** Adds one, or changes one when given its id. */
async function save(
  base: string,
  body: ServiceInput | ProductInput,
  id?: string
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(id ? `${base}/${id}` : base, {
      method: id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new MenuRequestError(OFFLINE);
  }
  if (response.ok) return;
  const answer = await response.json().catch(() => null);
  throw new MenuRequestError(
    typeof answer?.error === 'string' ? answer.error : OFFLINE,
    typeof answer?.field === 'string' ? answer.field : null
  );
}

export const saveMenuService = (
  businessId: string,
  service: ServiceInput,
  serviceId?: string
): Promise<void> =>
  save(`/api/businesses/${businessId}/services`, service, serviceId);

export const saveProduct = (
  businessId: string,
  product: ProductInput,
  productId?: string
): Promise<void> =>
  save(`/api/businesses/${businessId}/products`, product, productId);
