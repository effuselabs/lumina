import { PublicVisitChangedResponse } from '@/lib/booking/public-responses';
import { visitFromLink } from '@/lib/booking/visit-link';
import { takeAttempt, visitChangeLimits } from '@/lib/security/attempts';
import { cancelForClient, moveForClient } from '@/lib/services/client-visit';
import { VisitError } from '@/lib/services/visit-actions';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('move'), startTime: z.iso.datetime() }),
  z.object({ action: z.literal('cancel') }),
]);

const refuse = (status: number, type: string, userMessage: string) =>
  NextResponse.json({ error: { type, userMessage } }, { status });

/**
 * PATCH /api/public/visit/[visit] — a client moves or cancels their own visit
 * (#84). Public: no session, and the signed link from their email is the
 * check. It names one visit, and nothing in the request can name another.
 */
export async function PATCH(
  request: NextRequest,
  props: { params: Promise<{ visit: string }> }
) {
  const id = visitFromLink((await props.params).visit);
  if (!id) {
    return refuse(404, 'NOT_FOUND', 'This link doesn’t open an appointment.');
  }
  const parsed = change.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return refuse(400, 'VALIDATION_ERROR', 'Choose a time, then try again.');
  }

  try {
    if (!(await takeAttempt(visitChangeLimits(id)))) {
      return refuse(
        429,
        'TOO_MANY',
        'That’s a lot of changes in an hour. Call the salon for the next one.'
      );
    }
    const done =
      parsed.data.action === 'move'
        ? await moveForClient(id, new Date(parsed.data.startTime))
        : await cancelForClient(id);
    return NextResponse.json(PublicVisitChangedResponse.parse(done));
  } catch (error) {
    if (error instanceof VisitError) {
      return refuse(error.status, error.type, error.userMessage);
    }
    console.error('A client’s change to their visit failed:', error);
    return refuse(
      500,
      'SYSTEM_ERROR',
      'That didn’t go through. Try again in a moment, or call the salon.'
    );
  }
}
