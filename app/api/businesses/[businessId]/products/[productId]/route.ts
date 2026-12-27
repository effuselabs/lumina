import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { productSchema, saveProduct } from '@/lib/services/product-list';
import { NextRequest, NextResponse } from 'next/server';

/**
 * PATCH /api/businesses/[businessId]/products/[productId] — change a product
 * (#268). Never deleted here: past sales name it, so it comes off the list.
 */
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ businessId: string; productId: string }> }
) {
  const { businessId, productId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  const parsed = productSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Check the details' },
      { status: 400 }
    );
  }
  return (await saveProduct(access.businessId, parsed.data, productId))
    ? NextResponse.json({ ok: true })
    : NextResponse.json(
        { error: 'That product isn’t here any more.' },
        { status: 404 }
      );
}
