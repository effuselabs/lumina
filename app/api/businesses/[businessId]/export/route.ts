import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { routeDevice } from '@/lib/device/device-cookies';
import { businessContextSecurity } from '@/lib/security/business-context-security';
import { salonExport } from '@/lib/services/salon-export';
import { NextRequest, NextResponse } from 'next/server';

/**
 * POST /api/businesses/[businessId]/export — everything the salon has, as a
 * zip of spreadsheets (#287). The owner's alone: it has every client's
 * details and what the team is paid. A POST, so no link or picture on another
 * site can set one going.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER'],
  });
  if (!access.ok) return access.response;
  if (routeDevice(request).shared) {
    return NextResponse.json(
      { error: 'Download the salon’s records on your own device.' },
      { status: 403 }
    );
  }

  const file = await salonExport(access.businessId);
  await businessContextSecurity.createAuditLog({
    userId: access.userId,
    businessId: access.businessId,
    action: 'SALON_EXPORTED',
    resourceType: 'business',
    resourceId: access.businessId,
  });
  return new NextResponse(new Uint8Array(file), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="lumina-export.zip"',
      'Cache-Control': 'no-store',
    },
  });
}
