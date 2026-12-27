import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { productSchema, saveProduct } from '@/lib/services/product-list';
import { NextRequest, NextResponse } from 'next/server';

/** POST /api/businesses/[businessId]/products — add a product (#268). */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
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
  await saveProduct(access.businessId, parsed.data);
  return NextResponse.json({ ok: true }, { status: 201 });
}
