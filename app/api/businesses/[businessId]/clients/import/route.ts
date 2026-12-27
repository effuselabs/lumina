import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { routeDevice } from '@/lib/device/device-cookies';
import { businessContextSecurity } from '@/lib/security/business-context-security';
import {
  clientImportSchema,
  importClients,
} from '@/lib/services/client-import';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/businesses/[businessId]/clients/import — bring a client list in
 * (#248), for owners and managers. Without `confirm` it only says what would
 * happen.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;
  if (routeDevice(request).shared) {
    return NextResponse.json(
      { error: 'Bring a client list in on your own device.' },
      { status: 403 }
    );
  }

  const parsed = clientImportSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Choose a file' },
      { status: 400 }
    );
  }

  const result = await importClients(access.businessId, parsed.data);
  if (!result.ok) {
    return NextResponse.json({ error: result.message }, { status: 400 });
  }
  if (result.added !== null) {
    // How many, never who: the log outlives a client asking to be deleted.
    await businessContextSecurity.createAuditLog({
      userId: access.userId,
      businessId: access.businessId,
      action: 'CLIENTS_IMPORTED',
      resourceType: 'client',
      metadata: { added: result.added },
    });
  }
  return NextResponse.json({ plan: result.plan, added: result.added });
}
