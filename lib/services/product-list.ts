import { prisma } from '@/lib/prisma';
import { InputSanitizer } from '@/lib/security/input-sanitizer';
import { z } from 'zod';

/**
 * What the salon sells besides its services (#268): shampoo, wax, gift sets.
 * A name and a price, to add to a sale; stock isn't counted.
 */
export interface ShelfProduct {
  id: string;
  name: string;
  /** In the salon's currency. */
  price: number;
  /** Off means kept for the sales that name it, and offered nowhere. */
  isActive: boolean;
}

export async function shelf(businessId: string): Promise<ShelfProduct[]> {
  const products = await prisma.product.findMany({
    where: { businessId },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, retailPrice: true, isActive: true },
  });
  return products.map(({ retailPrice, ...product }) => ({
    ...product,
    name: InputSanitizer.sanitizeString(product.name),
    price: Number(retailPrice),
  }));
}

export const productSchema = z.strictObject({
  name: z.string().trim().min(1, 'Give the product a name').max(100),
  price: z
    .number({ error: 'Add a price' })
    .min(0, 'A price can’t be below zero')
    .max(99_999)
    .refine(
      price => Math.abs(price * 100 - Math.round(price * 100)) < 1e-6,
      'A price has at most two decimal places'
    ),
  isActive: z.boolean(),
});

export type ProductInput = z.output<typeof productSchema>;

/** Add a product, or change one; false when it isn't this salon's. */
export async function saveProduct(
  businessId: string,
  { name, price, isActive }: ProductInput,
  productId?: string
): Promise<boolean> {
  const data = { name, retailPrice: price, isActive };
  if (!productId) {
    await prisma.product.create({
      data: { ...data, businessId, category: 'Retail' },
    });
    return true;
  }
  const { count } = await prisma.product.updateMany({
    where: { id: productId, businessId },
    data,
  });
  return count > 0;
}
