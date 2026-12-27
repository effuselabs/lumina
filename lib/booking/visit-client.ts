import {
  type Availability,
  BookingRequestError,
  readJson,
} from './public-booking-client';

/**
 * The visit page's calls (#84). `signed` is the last part of the client's
 * link, and the only thing that says which visit is meant.
 */

const url = (signed: string) => `/api/public/visit/${signed}`;

/** One day's times, in the shape the booking page's time picker draws. */
export async function fetchTimesToMove(
  signed: string,
  visit: {
    start: Date;
    end: Date;
    staffId: string;
    staffName: string;
    totalPrice: number;
  },
  date: string,
  signal: AbortSignal
): Promise<Availability> {
  const response = await fetch(`${url(signed)}/times?date=${date}`, { signal });
  const { times, nextDate } = await readJson<{
    times: { startTime: string; endTime: string }[];
    nextDate: string | null;
  }>(response);
  return {
    slots: times.map(({ startTime, endTime }) => ({
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      staffId: visit.staffId,
      staffName: visit.staffName,
      totalDuration: (visit.end.getTime() - visit.start.getTime()) / 60_000,
      totalPrice: visit.totalPrice,
    })),
    alternatives: [],
    nextAvailableDate: nextDate,
  };
}

export type VisitChange =
  { action: 'move'; startTime: string } | { action: 'cancel' };

/** Whether an email about it is on its way to the client. */
export async function changeVisit(
  signed: string,
  change: VisitChange
): Promise<{ emailed: boolean }> {
  const response = await fetch(url(signed), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  }).catch(() => {
    throw new BookingRequestError(
      'OFFLINE',
      'That didn’t go through. Check your connection and try again.'
    );
  });
  return readJson<{ emailed: boolean }>(response);
}
