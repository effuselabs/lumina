import type { TaxRateRule } from './totals';

/**
 * A tax the salon charges and what it applies to (#268). The rate, and what
 * is taxed, are the owner's to say: they differ by province and by what is
 * sold, and they change. Nothing here knows a real one.
 */
export interface TaxRule extends TaxRateRule {
  /** Charged on services, or products, unless named in `except`. */
  onServices: boolean;
  onProducts: boolean;
  /** The services and products, by id, that go the other way. */
  except: string[];
}

export function isTaxed(
  rule: Omit<TaxRule, keyof TaxRateRule>,
  kind: 'SERVICE' | 'PRODUCT',
  id: string
): boolean {
  const usually = kind === 'SERVICE' ? rule.onServices : rule.onProducts;
  return usually !== rule.except.includes(id);
}

/** The rates charged on one service or product. */
export function ratesOn(
  rules: TaxRule[],
  kind: 'SERVICE' | 'PRODUCT',
  id: string
): string[] {
  return rules.filter(rule => isTaxed(rule, kind, id)).map(rule => rule.id);
}
