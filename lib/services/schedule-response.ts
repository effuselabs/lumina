import { NextResponse } from 'next/server';
import { ScheduleError } from './booked-visits';

/** A refused change to the schedule, with the visits in its way if any. */
export function scheduleRefusal(error: unknown): NextResponse {
  if (!(error instanceof ScheduleError)) {
    console.error('Schedule change failed:', error);
    return NextResponse.json(
      {
        error: { type: 'FAILED', userMessage: 'That didn’t save. Try again.' },
      },
      { status: 500 }
    );
  }
  return NextResponse.json(
    {
      error: {
        type: error.visits ? 'VISITS_BOOKED' : 'REFUSED',
        userMessage: error.userMessage,
        visits: error.visits,
      },
    },
    { status: error.status }
  );
}

export const invalid = (message = 'That can’t be saved.') =>
  NextResponse.json(
    { error: { type: 'VALIDATION_ERROR', userMessage: message } },
    { status: 400 }
  );
