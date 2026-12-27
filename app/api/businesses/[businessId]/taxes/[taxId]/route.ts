import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { deleteTax, saveTax, taxSchema } from '@/lib/services/taxes';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string; taxId: string }> };

const missing = () =>
  NextResponse.json(
    { error: 'That tax isn’t here any more.' },
    { status: 404 }
  );

/** PUT — change a sales tax (#268), all of it at once. The owner's. */
export async function PUT(request: NextRequest, props: Params) {
  const { businessId, taxId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER'],
  });
  if (!access.ok) return access.response;

  const parsed = taxSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Check the details' },
      { status: 400 }
    );
  }
  return (await saveTax(access.businessId, parsed.data, taxId))
    ? NextResponse.json({ ok: true })
    : missing();
}

/** DELETE — stop charging it. Past sales keep what they were charged. */
export async function DELETE(_request: NextRequest, props: Params) {
  const { businessId, taxId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER'],
  });
  if (!access.ok) return access.response;
  return (await deleteTax(access.businessId, taxId))
    ? NextResponse.json({ ok: true })
    : missing();
}
