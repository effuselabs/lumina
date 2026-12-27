import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { canBookAnyTime } from '@/lib/booking/booking-rules';
import { deskSlots } from '@/lib/services/desk-booking';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const query = z.object({
  serviceIds: z
    .string()
    .transform(value => value.split(',').filter(Boolean))
    .pipe(z.array(z.string().cuid()).min(1).max(5)),
  staffId: z.string().cuid().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A date looks like 2026-03-14'),
  anyTime: z
    .enum(['true', 'false'])
    .optional()
    .transform(value => value === 'true'),
});

/**
 * GET /api/businesses/[businessId]/desk/availability — the times the booking
 * sheet offers for a day (#159). With `anyTime`, for one stylist, the times
 * outside their hours too; owners and managers only.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = query.safeParse(params);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          'Choose the day and services again',
      },
      { status: 400 }
    );
  }
  const { serviceIds, staffId, date, anyTime } = parsed.data;
  if (anyTime && !canBookAnyTime(access.role)) {
    return NextResponse.json(
      { error: 'Only owners and managers can book outside hours.' },
      { status: 403 }
    );
  }

  try {
    const slots = await deskSlots({
      businessId: access.businessId,
      serviceIds,
      staffId,
      date,
      anyTime,
    });
    return NextResponse.json({ date, slots });
  } catch (error) {
    console.error('Desk availability failed:', error);
    return NextResponse.json(
      { error: 'Times couldn’t be loaded. Try again.' },
      { status: 500 }
    );
  }
}
