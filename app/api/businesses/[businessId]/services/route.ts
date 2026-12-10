import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { saveService, serviceSchema } from '@/lib/services/service-menu';
import { NextRequest, NextResponse } from 'next/server';

const MANAGERS = ['OWNER', 'MANAGER'] as const;

/** POST /api/businesses/[businessId]/services — add a service (#164). */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: [...MANAGERS],
  });
  if (!access.ok) return access.response;

  const parsed = serviceSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: issue?.message ?? 'Check the details',
        field: issue?.path[0] ?? null,
      },
      { status: 400 }
    );
  }

  const result = await saveService(access.businessId, parsed.data);
  if (!result?.ok) {
    return NextResponse.json(
      { error: result?.message, field: result?.field ?? null },
      { status: 409 }
    );
  }
  return NextResponse.json({ id: result.id }, { status: 201 });
}
