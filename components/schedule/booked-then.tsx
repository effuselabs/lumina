import { dayLabels } from '@/lib/booking/booking-days';
import { clockLabel } from '@/lib/calendar/day-layout';
import type { BookedVisit } from '@/lib/schedule/schedule-client';

/** Enough to act on; past this the calendar is the better list. */
const SHOWN = 12;

/**
 * Who is booked in the time about to be closed or blocked (#270), before it
 * is saved. Each opens its day on the calendar, in a tab of its own so what
 * was typed here stays.
 */
export function BookedThen({
  businessSlug,
  visits,
}: {
  businessSlug: string;
  visits: BookedVisit[];
}) {
  return (
    <div
      role="alert"
      data-booked-then
      className="border-line-strong rounded-lg border p-4"
    >
      <p className="text-ink-strong text-sm font-semibold">
        {visits.length === 1
          ? 'One visit is booked then'
          : `${visits.length} visits are booked then`}
      </p>
      <p className="text-ink-soft mt-1 text-sm">
        {visits.length === 1 ? 'It stays' : 'They stay'} booked until you move
        or cancel {visits.length === 1 ? 'it' : 'them'}, and nobody is told.
      </p>
      <ul className="divide-line border-line mt-3 divide-y border-t">
        {visits.slice(0, SHOWN).map(visit => (
          <li key={visit.id}>
            <a
              href={`/dashboard/${businessSlug}/appointments/calendar?date=${visit.date}`}
              target="_blank"
              rel="noreferrer"
              className="focus-visible:outline-focus group block py-2 text-sm focus-visible:outline-2"
            >
              <span className="text-ink-strong block font-medium underline-offset-4 group-hover:underline">
                {visit.clientName}, {dayLabels(visit.date).full} at{' '}
                {clockLabel(visit.start)}
                <span className="sr-only"> (opens in a new tab)</span>
              </span>
              <span className="text-ink-muted block">
                {visit.what} with {visit.stylist}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {visits.length > SHOWN && (
        <p className="text-ink-muted border-line border-t pt-2 text-sm">
          And {visits.length - SHOWN} more.
        </p>
      )}
    </div>
  );
}
