import { taxSchema } from '@/lib/services/taxes';
import { type TaxRule, isTaxed, ratesOn } from '@/lib/sales/taxes';

/** What each tax is charged on is the owner's choice (#268). */

jest.mock('@/lib/prisma', () => ({ prisma: {} }));

const tax = (change: Partial<TaxRule>): TaxRule => ({
  id: 'gst',
  name: 'GST',
  rate: 5,
  onServices: true,
  onProducts: true,
  except: [],
  ...change,
});

it('follows the default, unless a service or product goes the other way', () => {
  const goods = tax({
    id: 'pst',
    onServices: false,
    except: ['nails', 'gift'],
  });
  expect(isTaxed(goods, 'SERVICE', 'cut')).toBe(false);
  expect(isTaxed(goods, 'SERVICE', 'nails')).toBe(true);
  expect(isTaxed(goods, 'PRODUCT', 'shampoo')).toBe(true);
  expect(isTaxed(goods, 'PRODUCT', 'gift')).toBe(false);
  expect(ratesOn([tax({}), goods], 'SERVICE', 'cut')).toEqual(['gst']);
  expect(ratesOn([tax({}), goods], 'SERVICE', 'nails')).toEqual(['gst', 'pst']);
});

it('takes a rate as exact as Quebec’s, and nothing past three decimals', () => {
  const parse = (rate: number) =>
    taxSchema.safeParse({
      name: 'QST',
      rate,
      onServices: true,
      onProducts: true,
      except: [],
    }).success;
  expect([9.975, 0, 5, 100].map(parse)).toEqual([true, true, true, true]);
  expect([-1, 101, 9.9755, Number.NaN].map(parse)).toEqual([
    false,
    false,
    false,
    false,
  ]);
});
