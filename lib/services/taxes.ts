import { prisma } from '@/lib/prisma';
import type { TaxRule } from '@/lib/sales/taxes';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';

/**
 * The salon's sales taxes (#268). Changing or removing one changes no past
 * sale: each sale keeps the names and rates it was charged.
 */

const rate = z
  .number({ error: 'Enter the rate as a percentage' })
  .min(0, 'A rate can’t be below zero')
  .max(100, 'A rate is at most 100%')
  .refine(
    percent => Math.abs(percent * 1000 - Math.round(percent * 1000)) < 1e-6,
    'A rate has at most three decimal places'
  );

export const taxSchema = z.strictObject({
  name: z.string().trim().min(1, 'Give the tax a name').max(40),
  rate,
  onServices: z.boolean(),
  onProducts: z.boolean(),
  except: z.array(z.string().cuid()).max(1000),
});

export type TaxInput = z.output<typeof taxSchema>;

/** More than any place charges at once, so a stuck button can't add more. */
const MOST = 8;

/** The taxes to charge now, in the order a receipt lists them. */
export async function taxRules(
  businessId: string,
  db: Prisma.TransactionClient = prisma
): Promise<TaxRule[]> {
  const rates = await db.taxRate.findMany({
    where: { businessId },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      name: true,
      rate: true,
      onServices: true,
      onProducts: true,
      choices: { select: { serviceId: true, productId: true, applies: true } },
    },
  });
  return rates.map(tax => ({
    id: tax.id,
    name: tax.name,
    rate: Number(tax.rate),
    onServices: tax.onServices,
    onProducts: tax.onProducts,
    except: tax.choices.flatMap(choice => {
      const usually = choice.serviceId ? tax.onServices : tax.onProducts;
      const id = choice.serviceId ?? choice.productId;
      return id && choice.applies !== usually ? [id] : [];
    }),
  }));
}

/** Everything a tax can be charged on, for the owner to choose from. */
export async function taxables(businessId: string): Promise<{
  services: { id: string; name: string }[];
  products: { id: string; name: string }[];
}> {
  const list = {
    where: { businessId, isActive: true },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  } as const;
  const [services, products] = await Promise.all([
    prisma.service.findMany(list),
    prisma.product.findMany(list),
  ]);
  return { services, products };
}

/**
 * Add a tax, or change one when given its id. False when it isn't this
 * salon's, or when there are too many already.
 */
export async function saveTax(
  businessId: string,
  input: TaxInput,
  taxId?: string
): Promise<boolean> {
  const { except, ...fields } = input;
  return prisma.$transaction(async tx => {
    const count = await tx.taxRate.count({
      where: taxId ? { id: taxId, businessId } : { businessId },
    });
    if (taxId ? count === 0 : count >= MOST) return false;

    // Only this salon's: an id from anywhere else is left out.
    const mine = { where: { businessId, id: { in: except } } };
    const [services, products] = await Promise.all([
      tx.service.findMany({ ...mine, select: { id: true } }),
      tx.product.findMany({ ...mine, select: { id: true } }),
    ]);
    const choices = {
      create: [
        ...services.map(({ id }) => ({
          serviceId: id,
          applies: !input.onServices,
        })),
        ...products.map(({ id }) => ({
          productId: id,
          applies: !input.onProducts,
        })),
      ],
    };
    if (taxId) {
      await tx.taxChoice.deleteMany({ where: { taxRateId: taxId } });
      await tx.taxRate.update({
        where: { id: taxId },
        data: { ...fields, choices },
      });
    } else {
      await tx.taxRate.create({
        data: { ...fields, businessId, position: count, choices },
      });
    }
    return true;
  });
}

export async function deleteTax(
  businessId: string,
  taxId: string
): Promise<boolean> {
  const { count } = await prisma.taxRate.deleteMany({
    where: { id: taxId, businessId },
  });
  return count > 0;
}
