import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { invalid, scheduleRefusal } from '@/lib/services/schedule-response';
import {
  removeTimeAway,
  saveTimeAway,
  timeAwaySchema,
} from '@/lib/services/time-away';
import { NextRequest, NextResponse } from 'next/server';

type Params = {
  params: Promise<{ businessId: string; staffId: string; awayId: string }>;
};

/** PUT …/time-away/[awayId] — change a time away (#270). */
export async function PUT(request: NextRequest, props: Params) {
  const { businessId, staffId, awayId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = timeAwaySchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) return invalid(parsed.error.issues[0]?.message);
  try {
    return NextResponse.json(
      await saveTimeAway(
        access.businessId,
        staffId,
        access,
        parsed.data,
        awayId
      )
    );
  } catch (error) {
    return scheduleRefusal(error);
  }
}

/** DELETE …/time-away/[awayId] — they're working after all. */
export async function DELETE(_: NextRequest, props: Params) {
  const { businessId, staffId, awayId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;
  try {
    await removeTimeAway(access.businessId, staffId, access, awayId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return scheduleRefusal(error);
  }
}
