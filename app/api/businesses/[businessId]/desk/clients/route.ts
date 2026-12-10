import { routeDevice } from '@/lib/device/device-cookies';
import { privateClients } from '@/lib/device/private-view';
import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { findDeskClients } from '@/lib/services/desk-booking';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const query = z.object({ q: z.string().trim().min(1).max(80) });

/**
 * GET /api/businesses/[businessId]/desk/clients?q= — clients matching what
 * was typed into the booking sheet (#159), at most eight.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = query.safeParse({
    q: new URL(request.url).searchParams.get('q') ?? '',
  });
  if (!parsed.success) return NextResponse.json({ clients: [] });

  const clients = await findDeskClients(access.businessId, parsed.data.q);
  return NextResponse.json({
    clients: routeDevice(request).shared ? privateClients(clients) : clients,
  });
}
