import { sendDueReminders } from '@/lib/services/reminders';
import { timingSafeEqual } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';

function isScheduler(request: NextRequest, secret: string): boolean {
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * POST /api/cron/reminders — send the reminders that are due, now (#195).
 *
 * The server does this by itself every ten minutes
 * (`lib/services/reminder-timer.ts`). This is for a deployment that sleeps
 * between requests, and for the tests. A caller proves itself with
 * CRON_SECRET; without one set, nobody can call it.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !isScheduler(request, secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    return NextResponse.json(await sendDueReminders());
  } catch (error) {
    console.error('Reminders didn’t run:', error);
    return NextResponse.json(
      { error: 'Reminders didn’t run' },
      { status: 500 }
    );
  }
}
