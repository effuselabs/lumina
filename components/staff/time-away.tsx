'use client';

import type { AwayStart } from '@/components/schedule/away-sheet';
import { Button } from '@/components/ui/button';
import { awayInWords } from '@/lib/calendar/away-words';
import { AWAY_NAMES } from '@/lib/calendar/time-away';
import { useBookedRevision } from '@/lib/desk/booked';
import {
  type TimeAwayRecord,
  fetchTimeAway,
} from '@/lib/schedule/schedule-client';
import { Suspense, lazy, useEffect, useState } from 'react';

const AwaySheet = lazy(() => import('@/components/schedule/away-sheet'));

/** A stylist's days off, breaks and blocked time from today on (#270). */
export function TimeAway({
  businessId,
  businessSlug,
  role,
  today,
  stylist,
}: {
  businessId: string;
  businessSlug: string;
  role: string;
  today: string;
  stylist: { id: string; name: string };
}) {
  const [away, setAway] = useState<TimeAwayRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState<{
    open: boolean;
    start: AwayStart;
    key: number;
  } | null>(null);
  // Said by the sheet when it saves.
  const revision = useBookedRevision();

  useEffect(() => {
    let current = true;
    fetchTimeAway(businessId, stylist.id)
      .then(all => current && setAway(all))
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [businessId, stylist.id, revision]);

  const show = (id?: string) =>
    setSheet(current => ({
      open: true,
      start: { staffId: stylist.id, date: today, id },
      key: (current?.key ?? 0) + 1,
    }));

  return (
    <section aria-labelledby="stylist-away" data-time-away>
      <h3
        id="stylist-away"
        className="text-ink-strong mb-1 text-sm font-semibold"
      >
        Time away
      </h3>
      {failed ? (
        <p className="text-ink-soft text-sm">
          That couldn’t be loaded. Close this and open it again.
        </p>
      ) : away && away.length === 0 ? (
        <p className="text-ink-soft text-sm">
          Days off, sick days and breaks go here, and come off the booking page.
        </p>
      ) : (
        <ul className="border-line divide-line divide-y border-y empty:hidden">
          {away?.map(each => (
            <li
              key={each.id}
              className="flex items-center justify-between gap-4 py-2"
            >
              <p className="min-w-0 text-sm">
                <span className="text-ink-strong block font-medium">
                  {AWAY_NAMES[each.kind]}
                </span>
                <span className="text-ink-soft block">{awayInWords(each)}</span>
                {each.note && (
                  <span className="text-ink-muted block">{each.note}</span>
                )}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => show(each.id)}
                aria-label={`Change ${AWAY_NAMES[each.kind].toLowerCase()}, ${awayInWords(each)}`}
              >
                Change
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="outline" className="mt-3" onClick={() => show()}>
        Add time away
      </Button>
      <Suspense fallback={null}>
        {sheet && (
          <AwaySheet
            key={sheet.key}
            businessId={businessId}
            businessSlug={businessSlug}
            role={role}
            stylists={[{ id: stylist.id, displayName: stylist.name }]}
            start={sheet.start}
            open={sheet.open}
            onOpenChange={open =>
              setSheet(current => current && { ...current, open })
            }
          />
        )}
      </Suspense>
    </section>
  );
}
