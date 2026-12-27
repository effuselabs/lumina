'use client';

import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { useDesk } from '@/components/desk/desk-context';
import { clockLabel } from '@/lib/calendar/day-layout';
import { lengthLabel, nowAndNext, todayFigures } from '@/lib/calendar/today';
import { dayLabels } from '@/lib/booking/booking-days';
import { DeskRequestError, actOnVisit } from '@/lib/desk/desk-client';
import type { CalendarVisit } from '@/lib/services/calendar-day';
import type { TodayView as View } from '@/lib/services/today';
import { CalendarPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

/** How many rows each list shows before pointing at the calendar. */
const ROWS = 6;

interface TodayViewProps {
  businessId: string;
  businessSlug: string;
  businessName: string;
  role: string;
  userName: string;
  view: View;
}

/**
 * Today (#161), for owners and managers, and My day, for stylists: the
 * figures, who is in and who is next, and the time still to fill. Read on
 * the server from the calendar's own day, and read again every minute, so
 * a screen left open at the desk keeps up.
 *
 * Plain elements rather than the Button primitive: this page's JavaScript
 * budget is the dashboard's, and none of these need its states.
 */
export function TodayView({
  businessId,
  businessSlug,
  businessName,
  role,
  userName,
  view,
}: TodayViewProps) {
  const desk = useDesk();
  const router = useRouter();
  const [visits, setVisits] = useState(view.day.visits);
  const [problem, setProblem] = useState<{ id: string; text: string }>();

  useEffect(() => setVisits(view.day.visits), [view.day.visits]);
  useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), 60_000);
    return () => window.clearInterval(timer);
  }, [router]);

  const day = { ...view.day, visits };
  const figures = todayFigures(day, view.now);
  const upcoming = nowAndNext(day, view.now);
  const mine = view.mode === 'stylist';
  const stylistName = (id: string) =>
    view.day.stylists.find(stylist => stylist.id === id)?.displayName ?? '';
  const money = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: view.currency,
  });
  const calendarHref = `/dashboard/${businessSlug}/appointments/calendar`;

  const setArrival = (id: string, checkedInAt: string | null) =>
    setVisits(current =>
      current.map(visit =>
        visit.id === id ? { ...visit, checkedInAt } : visit
      )
    );

  const arrive = async (visit: CalendarVisit, here: boolean) => {
    setProblem(undefined);
    setArrival(visit.id, here ? new Date().toISOString() : null);
    try {
      await actOnVisit(businessId, visit.id, {
        action: here ? 'check-in' : 'undo-check-in',
      });
    } catch (error) {
      setArrival(visit.id, visit.checkedInAt);
      setProblem({
        id: visit.id,
        text:
          error instanceof DeskRequestError
            ? error.userMessage
            : 'That didn’t save. Check the connection and try again.',
      });
    }
  };

  const arrivedAt = (iso: string) =>
    new Intl.DateTimeFormat('en-US', {
      timeZone: view.day.timezone,
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));

  const strip: { label: string; value: string; note?: string }[] = [
    { label: mine ? 'Your visits' : 'Visits', value: String(figures.visits) },
    { label: 'Arrived', value: String(figures.arrived) },
    { label: 'Still to come', value: String(figures.stillToCome) },
    {
      label: mine ? 'Your free time' : 'Free time',
      value: lengthLabel(figures.freeMinutes),
      note: 'Gaps of 30 min or more',
    },
  ];
  if (view.takings !== null) {
    strip.push({
      label: 'Takings',
      value: money.format(view.takings),
      note: 'Sales less refunds, before tax',
    });
  }

  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={userName}
      businessName={businessName}
    >
      <div className="space-y-8" data-today={view.mode}>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-ink-muted text-sm">
              {mine ? 'My day' : `Today at ${businessName}`}
            </p>
            <h1 className="font-display text-ink-strong text-3xl leading-tight font-normal">
              {dayLabels(view.day.date).full}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="border-line-strong text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2"
              onClick={() => desk.book()}
            >
              <CalendarPlus className="size-4" aria-hidden="true" />
              New appointment
            </button>
            <Link
              href={calendarHref}
              className="text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus inline-flex h-10 items-center rounded-lg px-3 text-sm font-medium underline-offset-4 transition-colors duration-(--duration-fast) hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Calendar
            </Link>
          </div>
        </header>

        {/* The figures, ruled like a day sheet: a hairline between each. */}
        <dl
          className="border-line grid grid-cols-2 border-t sm:flex sm:border-y"
          data-figures
        >
          {strip.map(figure => (
            <div
              key={figure.label}
              className="border-line flex min-w-0 flex-1 flex-col gap-1 border-b py-4 odd:pr-4 last:odd:col-span-2 even:border-l even:pl-4 sm:border-b-0 sm:border-l sm:px-5 sm:first:border-l-0 sm:first:pl-0 sm:last:pr-0"
              data-figure={figure.label}
            >
              <dt className="text-ink-soft text-xs font-medium tracking-wide uppercase">
                {figure.label}
              </dt>
              <dd className="font-display text-ink-strong text-3xl leading-none font-normal tabular-nums">
                {figure.value}
              </dd>
              {figure.note && (
                <dd className="text-ink-muted text-xs">{figure.note}</dd>
              )}
            </div>
          ))}
        </dl>

        <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
          <section aria-labelledby="now-and-next" className="min-w-0">
            <h2
              id="now-and-next"
              className="text-ink-strong mb-3 text-lg font-semibold"
            >
              Now and next
            </h2>
            {upcoming.length === 0 ? (
              <p className="border-line text-ink-muted rounded-lg border border-dashed p-6 text-sm">
                {figures.visits === 0
                  ? 'Nothing booked today.'
                  : 'Everyone booked today has been seen.'}
              </p>
            ) : (
              <ol className="border-line divide-line divide-y border-y">
                {upcoming.slice(0, ROWS).map(visit => {
                  const current = visit.start <= view.now;
                  return (
                    <li
                      key={visit.id}
                      className="relative flex items-center gap-4 py-3"
                      data-next-visit={visit.client.name}
                    >
                      {current && (
                        <span
                          aria-hidden="true"
                          className="bg-gold absolute top-2 bottom-2 -left-3 w-0.5 rounded-full"
                        />
                      )}
                      <p className="text-ink-strong w-20 shrink-0 text-sm tabular-nums">
                        {current && (
                          <span className="text-ink-gold block text-xs font-semibold tracking-wide uppercase">
                            Now
                          </span>
                        )}
                        {clockLabel(visit.start)}
                      </p>
                      <div className="min-w-0 flex-1">
                        <p className="text-ink-strong truncate font-medium">
                          {visit.client.name}
                        </p>
                        <p className="text-ink-soft truncate text-sm">
                          {visit.services
                            .map(service => service.name)
                            .join(', ')}
                          {mine ? '' : ` · ${stylistName(visit.staffId)}`}
                        </p>
                        {problem?.id === visit.id && (
                          <p role="alert" className="text-ink-error text-sm">
                            {problem.text}
                          </p>
                        )}
                      </div>
                      {visit.checkedInAt ? (
                        <p className="text-ink-success shrink-0 text-right text-sm">
                          Arrived {arrivedAt(visit.checkedInAt)}
                          <button
                            type="button"
                            className="text-ink-soft hover:text-ink-strong focus-visible:outline-focus block w-full text-right text-xs underline underline-offset-4 focus-visible:outline-2"
                            onClick={() => arrive(visit, false)}
                            aria-label={`Undo ${visit.client.name}’s check-in`}
                          >
                            Undo
                          </button>
                        </p>
                      ) : (
                        <button
                          type="button"
                          className="bg-ink-strong text-surface hover:bg-ink focus-visible:outline-focus h-9 shrink-0 rounded-lg px-3 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2"
                          onClick={() => arrive(visit, true)}
                          aria-label={`Check in ${visit.client.name}`}
                        >
                          Check in
                        </button>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {upcoming.length > ROWS && (
              <p className="text-ink-soft mt-3 text-sm">
                {upcoming.length - ROWS} more later today.{' '}
                <Link
                  href={calendarHref}
                  className="text-ink-strong underline underline-offset-4"
                >
                  See the whole day
                </Link>
              </p>
            )}
          </section>

          <section aria-labelledby="to-fill" className="min-w-0">
            <h2
              id="to-fill"
              className="text-ink-strong mb-3 text-lg font-semibold"
            >
              Time to fill
            </h2>
            {view.gaps.length === 0 ? (
              <p className="border-line text-ink-muted rounded-lg border border-dashed p-6 text-sm">
                No gaps of half an hour or more left today.
              </p>
            ) : (
              <ul className="border-line divide-line divide-y border-y">
                {view.gaps.slice(0, ROWS).map(gap => {
                  const who = stylistName(gap.staffId);
                  return (
                    <li
                      key={`${gap.staffId}-${gap.start}`}
                      className="flex items-center gap-4 py-3"
                      data-gap
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-ink-strong text-sm tabular-nums">
                          {clockLabel(gap.start)} – {clockLabel(gap.end)}
                          <span className="text-ink-muted">
                            {' '}
                            · {lengthLabel(gap.end - gap.start)}
                          </span>
                        </p>
                        {!mine && (
                          <p className="text-ink-soft truncate text-sm">
                            {who}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        className="border-line-strong text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus h-9 shrink-0 rounded-lg border px-3 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2"
                        onClick={() =>
                          desk.book({
                            staffId: gap.staffId,
                            startTime: gap.startTime,
                          })
                        }
                        aria-label={`Book ${who} at ${clockLabel(gap.start)}`}
                      >
                        Book
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {view.gaps.length > ROWS && (
              <p className="text-ink-soft mt-3 text-sm">
                {view.gaps.length - ROWS} more.{' '}
                <Link
                  href={calendarHref}
                  className="text-ink-strong underline underline-offset-4"
                >
                  Find them on the calendar
                </Link>
              </p>
            )}
          </section>
        </div>

        <p className="text-ink-muted text-xs">
          Times are the salon’s ({view.day.timezone.replace(/_/g, ' ')}).
          {mine && view.takings === null
            ? ' The salon’s takings show here if the owner shares them.'
            : ''}
        </p>
      </div>
    </DashboardLayout>
  );
}
