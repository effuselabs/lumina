import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  closedDatesSchema,
  openAgainSchema,
  removeClosedDates,
  saveClosedDates,
} from '@/lib/services/closed-dates';
import { invalid, scheduleRefusal } from '@/lib/services/schedule-response';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string }> };

/**
 * PUT /api/businesses/[businessId]/closed-dates — close the salon for some
 * dates, or give them hours of their own (#270). Answers 409 with the visits
 * booked then until they have been seen.
 */
export async function PUT(request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  const parsed = closedDatesSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  try {
    await saveClosedDates(access.businessId, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return scheduleRefusal(error);
  }
}

/** DELETE …/closed-dates?from=&until= — back to the usual hours. */
export async function DELETE(request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  const parsed = openAgainSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams)
  );
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  await removeClosedDates(access.businessId, parsed.data);
  return NextResponse.json({ ok: true });
}
