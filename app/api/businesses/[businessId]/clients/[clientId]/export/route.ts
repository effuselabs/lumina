import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { routeDevice } from '@/lib/device/device-cookies';
import { zipFile } from '@/lib/http/zip-file';
import { clientExport } from '@/lib/services/salon-export';
import { recordAction } from '@/lib/services/audit';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/businesses/[businessId]/clients/[clientId]/export — everything
 * the salon has on one client, to hand them when they ask (#71). For owners
 * and managers.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string; clientId: string }> }
) {
  const { businessId, clientId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;
  if (routeDevice(request).shared) {
    return NextResponse.json(
      { error: 'Download a client’s records on your own device.' },
      { status: 403 }
    );
  }

  const file = await clientExport(access.businessId, clientId);
  if (!file) {
    return NextResponse.json(
      { error: 'That client isn’t here.' },
      { status: 404 }
    );
  }
  await recordAction({
    userId: access.userId,
    businessId: access.businessId,
    action: 'CLIENT_EXPORTED',
    resourceType: 'client',
    resourceId: clientId,
  });
  return zipFile(file);
}
