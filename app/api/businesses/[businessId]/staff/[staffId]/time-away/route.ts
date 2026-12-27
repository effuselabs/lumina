import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { invalid, scheduleRefusal } from '@/lib/services/schedule-response';
import {
  saveTimeAway,
  timeAwayFor,
  timeAwaySchema,
} from '@/lib/services/time-away';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string; staffId: string }> };

/**
 * GET /api/businesses/[businessId]/staff/[staffId]/time-away — a stylist's
 * days off, breaks and blocked time from today on (#270). Owners and
 * managers for anyone, a stylist for themselves.
 */
export async function GET(_: NextRequest, props: Params) {
  const { businessId, staffId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;
  try {
    return NextResponse.json({
      timeAway: await timeAwayFor(access.businessId, staffId, access),
    });
  } catch (error) {
    return scheduleRefusal(error);
  }
}

/** POST …/time-away — answers 409 with the visits booked then until seen. */
export async function POST(request: NextRequest, props: Params) {
  const { businessId, staffId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = timeAwaySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  try {
    return NextResponse.json(
      await saveTimeAway(access.businessId, staffId, access, parsed.data),
      { status: 201 }
    );
  } catch (error) {
    return scheduleRefusal(error);
  }
}
