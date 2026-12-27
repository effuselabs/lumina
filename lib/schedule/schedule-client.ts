import type { BookedVisit } from '@/lib/services/booked-visits';
import type {
  ClosedDates,
  ClosedDatesInput,
} from '@/lib/services/closed-dates';
import type { TimeAwayInput, TimeAwayRecord } from '@/lib/services/time-away';

/** Closed dates and time away, from the browser (#270). Types only. */
export type {
  BookedVisit,
  ClosedDates,
  ClosedDatesInput,
  TimeAwayInput,
  TimeAwayRecord,
};

/** A refusal to show as it is, with the visits booked then if that's why. */
export class ScheduleRequestError extends Error {
  constructor(
    message: string,
    readonly visits: BookedVisit[] | null = null
  ) {
    super(message);
    this.name = 'ScheduleRequestError';
  }
}

const OFFLINE = 'That didn’t save. Check the connection and try again.';

async function send<T>(url: string, method: string, body?: unknown) {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new ScheduleRequestError(OFFLINE);
  }
  const answer = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ScheduleRequestError(
      answer?.error?.userMessage ?? OFFLINE,
      answer?.error?.visits ?? null
    );
  }
  return answer as T;
}

const awayUrl = (businessId: string, staffId: string) =>
  `/api/businesses/${businessId}/staff/${staffId}/time-away`;

export async function fetchTimeAway(
  businessId: string,
  staffId: string
): Promise<TimeAwayRecord[]> {
  const { timeAway } = await send<{ timeAway: TimeAwayRecord[] }>(
    awayUrl(businessId, staffId),
    'GET'
  );
  return timeAway;
}

export async function saveTimeAway(
  businessId: string,
  staffId: string,
  away: TimeAwayInput,
  id?: string
): Promise<void> {
  const url = awayUrl(businessId, staffId);
  await send(id ? `${url}/${id}` : url, id ? 'PUT' : 'POST', away);
}

export async function removeTimeAway(
  businessId: string,
  staffId: string,
  id: string
): Promise<void> {
  await send(`${awayUrl(businessId, staffId)}/${id}`, 'DELETE');
}

const closedUrl = (businessId: string) =>
  `/api/businesses/${businessId}/closed-dates`;

export async function saveClosedDates(
  businessId: string,
  dates: ClosedDatesInput
): Promise<void> {
  await send(closedUrl(businessId), 'PUT', dates);
}

export async function removeClosedDates(
  businessId: string,
  { from, until }: { from: string; until: string }
): Promise<void> {
  await send(
    `${closedUrl(businessId)}?${new URLSearchParams({ from, until })}`,
    'DELETE'
  );
}
