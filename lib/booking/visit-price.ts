import type { BookableService } from '@/lib/services/public-booking-catalogue';
import { formatMoney } from './booking-format';

/** What these services cost together with one stylist (#222). */
export function priceWith(
  services: Pick<BookableService, 'price' | 'staff'>[],
  staffId: string
): number {
  return services.reduce(
    (sum, { price, staff }) =>
      sum + (staff.find(({ id }) => id === staffId)?.price ?? price),
    0
  );
}

/** "$65", or "From $65" where it depends on who does it. */
export function priceRange(prices: number[], currency: string): string {
  const lowest = Math.min(...prices);
  const price = formatMoney(lowest, currency);
  return prices.some(other => other > lowest) ? `From ${price}` : price;
}
