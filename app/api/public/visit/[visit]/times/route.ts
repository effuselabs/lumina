import { visitFromLink } from '@/lib/booking/visit-link';
import { PublicVisitTimesResponse } from '@/lib/booking/public-responses';
import {
  publicBookingRateLimiters,
  withPublicBookingRateLimit,
} from '@/lib/security/public-booking-rate-limiter';
import { timesForClient } from '@/lib/services/client-visit';
import { VisitError } from '@/lib/services/visit-actions';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const day = z.iso.date();

const refuse = (status: number, type: string, userMessage: string) =>
  NextResponse.json({ error: { type, userMessage } }, { status });

/**
 * GET /api/public/visit/[visit]/times?date=2026-12-10 — the times a client can
 * move their visit to that day. Public, on the signed link, like the change
 * itself.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ visit: string }> }
) {
  const id = visitFromLink((await props.params).visit);
  if (!id) {
    return refuse(404, 'NOT_FOUND', 'This link doesn’t open an appointment.');
  }
  const limit = await withPublicBookingRateLimit(
    request,
    publicBookingRateLimiters.availability
  );
  if (!limit.success) {
    return refuse(
      429,
      'TOO_MANY',
      'Too many tries in a row. Wait a minute, then try again.'
    );
  }
  const date = day.safeParse(request.nextUrl.searchParams.get('date'));
  if (!date.success) {
    return refuse(400, 'VALIDATION_ERROR', 'Choose the day again.');
  }

  try {
    const found = await timesForClient(id, date.data);
    return NextResponse.json(PublicVisitTimesResponse.parse(found), {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    if (error instanceof VisitError) {
      return refuse(error.status, error.type, error.userMessage);
    }
    console.error('Times for a client’s move failed:', error);
    return refuse(
      500,
      'SYSTEM_ERROR',
      'The times couldn’t be loaded. Try again in a moment.'
    );
  }
}
