import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { routeDevice } from '@/lib/device/device-cookies';
import { privateSearch } from '@/lib/device/private-view';
import {
  dashboardSearch,
  salonTimezone,
} from '@/lib/services/dashboard-search';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const query = z.object({ q: z.string().trim().min(1).max(80) });

/**
 * GET /api/businesses/[businessId]/search?q= — what the ⌘K palette finds
 * (#105): clients, their visits, services and the team, in this salon only.
 * A shared front-desk device gets clients by first name and initial.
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
  if (!parsed.success) {
    return NextResponse.json({
      clients: [],
      visits: [],
      services: [],
      staff: [],
    });
  }

  const results = await dashboardSearch(
    access.businessId,
    parsed.data.q,
    await salonTimezone(access.businessId)
  );
  return NextResponse.json(
    routeDevice(request).shared ? privateSearch(results) : results
  );
}
