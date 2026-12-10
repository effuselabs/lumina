import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { saveService, serviceSchema } from '@/lib/services/service-menu';
import { NextRequest, NextResponse } from 'next/server';

/**
 * PATCH /api/businesses/[businessId]/services/[serviceId] — change a service
 * (#164), all of it at once. A service is never deleted here: past visits
 * name it, so it comes off the menu instead (`isActive`).
 */
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ businessId: string; serviceId: string }> }
) {
  const { businessId, serviceId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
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

  const result = await saveService(access.businessId, parsed.data, serviceId);
  if (!result) {
    return NextResponse.json({ error: 'Service not found' }, { status: 404 });
  }
  if (!result.ok) {
    return NextResponse.json(
      { error: result.message, field: result.field },
      { status: 409 }
    );
  }
  return NextResponse.json({ id: result.id });
}
