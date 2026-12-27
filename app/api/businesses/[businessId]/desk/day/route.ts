import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { calendarDay } from '@/lib/services/calendar-day';
import { routeDevice } from '@/lib/device/device-cookies';
import { privateDay } from '@/lib/device/private-view';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const query = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A date looks like 2026-03-14'),
});

/**
 * GET /api/businesses/[businessId]/desk/day?date=YYYY-MM-DD — one day of the
 * calendar (#160): the stylists as columns with the hours they work, and the
 * visits, all on the salon's clock.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ businessId: string }> }
) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = query.safeParse(
    Object.fromEntries(new URL(request.url).searchParams)
  );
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

  try {
    const day = await calendarDay(access.businessId, parsed.data.date, access);
    return NextResponse.json(
      routeDevice(request).shared ? privateDay(day) : day
    );
  } catch (error) {
    console.error('Calendar day failed:', error);
    return NextResponse.json(
      { error: 'The calendar couldn’t load. Try again.' },
      { status: 500 }
    );
  }
}
