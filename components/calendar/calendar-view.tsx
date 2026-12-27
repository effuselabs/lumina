'use client';

import type { AwayStart } from '@/components/schedule/away-sheet';
import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { useDesk } from '@/components/desk/desk-context';
import { Button } from '@/components/ui/button';
import { toast, toastUndo } from '@/components/ui/toast';
import { bookingDays, dayLabels } from '@/lib/booking/booking-days';
import { canBookAnyTime } from '@/lib/booking/booking-rules';
import { clockLabel } from '@/lib/calendar/day-layout';
import { movedVisit } from '@/lib/calendar/moved-visit';
import {
  hiddenStylistsCookie,
  shownStylists,
} from '@/lib/calendar/shown-stylists';
import { clockTime, withinWindows } from '@/lib/calendar/working-hours';
import { fromWallClock } from '@/lib/calendar/zoned';
import { useBookedRevision } from '@/lib/desk/booked';
import {
  DeskRequestError,
  type VisitAction,
  actOnVisit,
  fetchCalendarDay,
} from '@/lib/desk/desk-client';
import type { CalendarDay, CalendarVisit } from '@/lib/services/calendar-day';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DayGrid, type Drop } from './day-grid';
import type { ChangeTo } from './change-form';
import { OverDialog, overlaps, useOver } from './over-dialog';
import { StylistPicker } from './stylist-picker';
import { type MoveTo, VisitPanel } from './visit-panel';

const AwaySheet = lazy(() => import('@/components/schedule/away-sheet'));

/** Minutes past the salon's midnight, now. */
function minutesNow(timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const part = (type: string) =>
    Number(parts.find(each => each.type === type)?.value ?? 0);
  return part('hour') * 60 + part('minute');
}

/** A quarter hour on the salon's calendar, as the instant the sheet takes. */
function salonInstant(date: string, minutes: number, timezone: string) {
  const [year, month, dayOfMonth] = date.split('-').map(Number);
  const wall = new Date(
    year,
    month - 1,
    dayOfMonth,
    Math.floor(minutes / 60),
    minutes % 60
  );
  return fromWallClock(wall, timezone).toISOString();
}

/** Whether the client is to be emailed about a change, and about its undoing. */
interface Telling {
  client: boolean;
}

/** Why the hours aren't the usual ones, when they aren't. */
function hoursNote({ salon, special }: CalendarDay): string | null {
  const name = special?.name ? ` for ${special.name}` : '';
  if (!salon) return `Closed${name}`;
  return special
    ? `Open ${clockLabel(salon.start)} to ${clockLabel(salon.end)}${name}`
    : null;
}

const shiftDate = (date: string, days: number) =>
  bookingDays(date, days + 1)[days].date;

const failed = (error: unknown) =>
  error instanceof DeskRequestError
    ? error.userMessage
    : 'That didn’t save. Check the connection and try again.';

/**
 * The calendar (#160): one day, a column per stylist, on the salon's clock.
 * Every action shows at once and is saved behind it; a save that fails puts
 * the screen back and says why. Moves and cancels offer Undo instead of
 * asking first.
 */
export function CalendarView({
  businessId,
  businessSlug,
  businessName,
  currency,
  canEmail,
  role,
  userName,
  initial,
  initiallyHidden,
}: {
  businessId: string;
  businessSlug: string;
  businessName: string;
  currency: string;
  /** Email is set up here, so clients can be told of a change. */
  canEmail: boolean;
  role: string;
  userName: string;
  initial: CalendarDay;
  /** Whose columns this device leaves off (#275). */
  initiallyHidden: string[];
}) {
  const desk = useDesk();
  const [day, setDay] = useState(initial);
  const [date, setDate] = useState(initial.date);
  const [hidden, setHidden] = useState(initiallyHidden);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [arrived, setArrived] = useState<ReadonlySet<string>>(new Set());
  const [now, setNow] = useState<number | null>(initial.now);
  const [awaySheet, setAwaySheet] = useState<{
    open: boolean;
    start: AwayStart;
    /** A fresh form each time. */
    key: number;
  } | null>(null);
  const booked = useBookedRevision();
  const anyTime = canBookAnyTime(role);
  // What is on screen already: the server sent the first day with the page.
  const read = useRef({ date, booked });
  const dateRef = useRef(date);
  dateRef.current = date;

  const load = useCallback(
    async (wanted: string, signal?: AbortSignal) => {
      setLoading(true);
      try {
        const next = await fetchCalendarDay(businessId, wanted, signal);
        setDay(next);
        setNow(next.now);
        setLoadError(null);
      } catch (error) {
        if (signal?.aborted) return;
        setLoadError(failed(error));
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [businessId]
  );

  // A new day, or something booked at the desk: read the day again.
  useEffect(() => {
    if (read.current.date === date && read.current.booked === booked) return;
    read.current = { date, booked };
    const controller = new AbortController();
    load(date, controller.signal);
    return () => controller.abort();
  }, [date, booked, load]);

  // The day in the address, so a reload or a link opens on it.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (date === day.today) url.searchParams.delete('date');
    else url.searchParams.set('date', date);
    window.history.replaceState(null, '', url);
  }, [date, day.today]);

  // The now-line moves with the clock, on today only.
  useEffect(() => {
    if (day.date !== day.today) return;
    const tick = () => setNow(minutesNow(day.timezone));
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [day.date, day.today, day.timezone]);

  // Someone is booked there already: an owner or manager may want both.
  const { asking, answer, act } = useOver(businessId, anyTime);

  const patchVisit = (id: string, change: Partial<CalendarVisit> | null) =>
    setDay(current => ({
      ...current,
      visits:
        change === null
          ? current.visits.filter(visit => visit.id !== id)
          : current.visits.map(visit =>
              visit.id === id ? { ...visit, ...change } : visit
            ),
    }));

  const restore = (visit: CalendarVisit) =>
    setDay(current => ({
      ...current,
      visits: current.visits.some(each => each.id === visit.id)
        ? current.visits.map(each => (each.id === visit.id ? visit : each))
        : [...current.visits, visit].sort((a, b) => a.start - b.start),
    }));

  /** Show it now, save it, and put it back if the save fails. */
  const optimistic = async (
    visit: CalendarVisit,
    change: Partial<CalendarVisit> | null,
    action: VisitAction
  ): Promise<boolean> => {
    patchVisit(visit.id, change);
    try {
      if (await act(visit, action)) return true;
      restore(visit);
      return false;
    } catch (error) {
      restore(visit);
      toast.error(failed(error));
      if (error instanceof DeskRequestError && error.type === 'CHANGED') {
        load(dateRef.current);
      }
      return false;
    }
  };

  const checkIn = async (visit: CalendarVisit) => {
    setArrived(current => new Set(current).add(visit.id));
    await optimistic(
      visit,
      { checkedInAt: new Date().toISOString() },
      { action: 'check-in' }
    );
  };

  const undoCheckIn = (visit: CalendarVisit) =>
    optimistic(visit, { checkedInAt: null }, { action: 'undo-check-in' });

  const finish = (visit: CalendarVisit, status: 'COMPLETED' | 'NO_SHOW') =>
    optimistic(
      visit,
      { status },
      { action: status === 'COMPLETED' ? 'finish' : 'no-show' }
    );

  /** Back to how it was; the server knows whether that was confirmed. */
  const reopen = (visit: CalendarVisit) =>
    optimistic(visit, { status: 'SCHEDULED' }, { action: 'reopen' });

  const describe = (staffId: string, start: number, toDate: string) => {
    const name =
      day.stylists.find(person => person.id === staffId)?.displayName ??
      'another stylist';
    const when =
      toDate === day.date
        ? clockLabel(start)
        : `${dayLabels(toDate).full} at ${clockLabel(start)}`;
    return `${when} with ${name}`;
  };

  /** What the message about a change says of its email, if one is going. */
  const emailing = (visit: CalendarVisit, tell: Telling, about: string) =>
    canEmail && tell.client && visit.client.email && !visit.checkedInAt
      ? {
          text: `${visit.client.firstName} will be emailed ${about}.`,
          stop: 'Don’t email',
          stopped: 'No email will be sent.',
          onStop: async () => {
            try {
              await actOnVisit(businessId, visit.id, { action: 'no-email' });
              tell.client = false;
              return true;
            } catch (error) {
              toast.error(failed(error));
              return false;
            }
          },
        }
      : undefined;

  const move = async (visit: CalendarVisit, to: MoveTo, tellThem = true) => {
    const tell = { client: tellThem };
    const length = visit.end - visit.start;
    const stylist = day.stylists.find(person => person.id === to.staffId);
    const sameDay = to.date === day.date;
    const outside =
      !sameDay ||
      !stylist ||
      !withinWindows(stylist.windows, to.start, to.start + length);
    if (sameDay && outside && !anyTime) {
      toast.error(`${stylist?.displayName ?? 'They'} isn’t working then.`);
      return;
    }
    setOpenId(null);
    const saved = await optimistic(
      visit,
      sameDay ? movedVisit(visit, to) : null,
      {
        action: 'move',
        staffId: to.staffId,
        date: to.date,
        time: clockTime(to.start),
        // Owners and managers may place a visit outside hours; for anyone
        // else the server checks the hours.
        anyTime: outside && anyTime,
        tell: tell.client,
      }
    );
    if (!saved) return;
    const from = day.date;
    const moved = !sameDay || to.start !== visit.start;
    toastUndo({
      message: `${visit.client.name} moved to ${describe(to.staffId, to.start, to.date)}`,
      then: emailing(
        visit,
        tell,
        moved ? 'the new time' : `that it’s with ${stylist?.displayName}`
      ),
      // Back where it was, under the same checks; then the day as it is.
      onUndo: async () => {
        try {
          await actOnVisit(businessId, visit.id, {
            action: 'move',
            staffId: visit.staffId,
            date: from,
            time: clockTime(visit.start),
            anyTime,
            over: anyTime && overlaps(day, visit),
            tell: tell.client,
          });
        } catch (error) {
          toast.error(failed(error));
        }
        load(dateRef.current);
      },
    });
  };

  /** Said in the form if it can't be saved, so what was typed stays. */
  const change = async (
    visit: CalendarVisit,
    to: ChangeTo
  ): Promise<boolean> => {
    const windows =
      day.stylists.find(person => person.id === to.staffId)?.windows ?? [];
    const length = to.services.reduce((sum, each) => sum + each.duration, 0);
    const saved = await act(visit, {
      action: 'change',
      ...to,
      anyTime:
        anyTime && !withinWindows(windows, visit.start, visit.start + length),
    });
    if (!saved) return false;
    load(dateRef.current);
    toastUndo({
      message: `${visit.client.name}’s visit changed`,
      onUndo: async () => {
        try {
          await actOnVisit(businessId, visit.id, {
            action: 'change',
            staffId: visit.staffId,
            services: visit.services.map(({ id, duration, price }) => ({
              id,
              duration,
              price,
            })),
            anyTime,
            over: anyTime && overlaps(day, visit),
          });
        } catch (error) {
          toast.error(failed(error));
        }
        load(dateRef.current);
      },
    });
    return true;
  };

  const drop = (target: Drop) => {
    const visit = day.visits.find(each => each.id === target.visitId);
    if (!visit) return;
    if (target.unable) {
      const name = day.stylists.find(each => each.id === target.staffId);
      toast.error(`${name?.displayName ?? 'They'} doesn’t do this service.`);
      return;
    }
    move(visit, {
      staffId: target.staffId,
      date: day.date,
      start: target.start,
    });
  };

  const cancel = async (visit: CalendarVisit, tellThem: boolean) => {
    const tell = { client: tellThem };
    setOpenId(null);
    const saved = await optimistic(visit, null, {
      action: 'cancel',
      tell: tell.client,
    });
    if (!saved) return;
    toastUndo({
      message: `${visit.client.name}’s ${clockLabel(visit.start)} visit cancelled`,
      // Nobody is told that a visit they have missed is off.
      then:
        Date.parse(visit.startTime) > Date.now()
          ? emailing(visit, tell, 'that it’s cancelled')
          : undefined,
      onUndo: async () => {
        restore(visit);
        try {
          await actOnVisit(businessId, visit.id, {
            action: 'reinstate',
            status: visit.status === 'CONFIRMED' ? 'CONFIRMED' : 'SCHEDULED',
            over: anyTime && overlaps(day, visit),
            tell: tell.client,
          });
        } catch (error) {
          patchVisit(visit.id, null);
          toast.error(failed(error));
        }
      },
    });
  };

  const pay = (visit: CalendarVisit) => {
    setOpenId(null);
    desk.pay({ id: visit.id, clientName: visit.client.name });
  };

  const rebook = (visit: CalendarVisit) => {
    setOpenId(null);
    desk.book({
      staffId: visit.staffId,
      serviceIds: visit.services.map(service => service.id),
      again: {
        visitId: visit.id,
        firstName: visit.client.firstName,
        lastName: visit.client.lastName,
        email: visit.client.email,
        phone: visit.client.phone,
      },
    });
  };

  // Whose time this person may block: anyone's, or their own (#270).
  const blockable = day.stylists.filter(
    stylist => anyTime || stylist.id === day.own
  );
  const openAway = (start: AwayStart) =>
    setAwaySheet(current => ({
      open: true,
      start,
      key: (current?.key ?? 0) + 1,
    }));

  const shownDay = useMemo(
    () => ({ ...day, stylists: shownStylists(day.stylists, hidden) }),
    [day, hidden]
  );
  const show = (ids: string[]) => {
    const here = day.stylists.map(stylist => stylist.id);
    // Someone hidden who isn't on this day stays hidden.
    const next = [
      ...hidden.filter(id => !here.includes(id)),
      ...here.filter(id => !ids.includes(id)),
    ];
    setHidden(next);
    document.cookie = hiddenStylistsCookie(businessSlug, next);
  };

  const labels = dayLabels(day.date);
  const isToday = date === day.today;
  const visit = day.visits.find(each => each.id === openId) ?? null;
  const count = day.visits.length;

  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={userName}
      businessName={businessName}
    >
      <div className="space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-ink-muted text-sm">
              {isToday ? 'Today' : labels.month} ·{' '}
              {count === 0
                ? 'Nothing booked'
                : `${count} visit${count === 1 ? '' : 's'}`}
              {hoursNote(day) && ` · ${hoursNote(day)}`}
            </p>
            <h1
              className="font-display text-ink-strong text-3xl leading-tight font-normal"
              aria-live="polite"
            >
              {labels.full}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Days" className="flex items-center gap-1">
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous day"
                onClick={() => setDate(current => shiftDate(current, -1))}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                disabled={isToday}
                onClick={() => setDate(day.today)}
              >
                Today
              </Button>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next day"
                onClick={() => setDate(current => shiftDate(current, 1))}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
              <label className="sr-only" htmlFor="calendar-date">
                Go to a day
              </label>
              <input
                id="calendar-date"
                type="date"
                value={date}
                onChange={event =>
                  event.target.value && setDate(event.target.value)
                }
                className="border-line-control bg-surface text-ink-strong focus-visible:outline-focus h-10 rounded-md border px-3 text-sm focus-visible:outline-2"
              />
            </nav>
            {day.stylists.length > 1 && (
              <StylistPicker
                stylists={day.stylists}
                shown={shownDay.stylists}
                own={day.own}
                onShow={show}
              />
            )}
            {blockable.length > 0 && (
              <Button
                variant="outline"
                onClick={() =>
                  openAway({
                    staffId: day.own ?? blockable[0].id,
                    date: day.date,
                  })
                }
              >
                Block time
              </Button>
            )}
            <Button
              icon={<Plus className="size-4" aria-hidden="true" />}
              onClick={() => desk.book()}
            >
              New appointment
            </Button>
          </div>
        </header>

        {loadError && (
          <p
            role="alert"
            className="bg-tint-error border-line-error text-ink-error rounded-md border px-4 py-3 text-sm"
          >
            {loadError}{' '}
            <button
              type="button"
              className="font-semibold underline underline-offset-4"
              onClick={() => load(date)}
            >
              Try again
            </button>
          </p>
        )}

        <div
          aria-busy={loading}
          className="transition-opacity duration-(--duration-fast) aria-busy:opacity-60"
        >
          {day.stylists.length === 0 ? (
            <p className="border-line text-ink-muted rounded-lg border p-8 text-center text-sm">
              No stylists yet. Add your team under Staff, and their days appear
              here.
            </p>
          ) : (
            <DayGrid
              day={shownDay}
              now={day.date === day.today ? now : null}
              arrived={arrived}
              onOpen={each => setOpenId(each.id)}
              onEmpty={(staffId, start) =>
                desk.book({
                  staffId,
                  startTime: salonInstant(day.date, start, day.timezone),
                })
              }
              onAway={each =>
                openAway({
                  staffId: each.staffId,
                  date: day.date,
                  id: each.id,
                })
              }
              onDrop={drop}
            />
          )}
        </div>
        <p className="text-ink-muted text-xs">
          Times are the salon’s ({day.timezone.replace(/_/g, ' ')}). Drag a
          visit to move it, or open it to check the client in.
        </p>
      </div>

      <VisitPanel
        day={day}
        visit={visit}
        now={now}
        currency={currency}
        canEmail={canEmail}
        businessId={businessId}
        businessName={businessName}
        onClose={() => setOpenId(null)}
        onCheckIn={checkIn}
        onUndoCheckIn={undoCheckIn}
        onFinish={finish}
        onReopen={reopen}
        onPay={pay}
        onRebook={rebook}
        onMove={move}
        onChange={change}
        onCancel={cancel}
      />
      <OverDialog asking={asking} onAnswer={answer} />
      <Suspense fallback={null}>
        {awaySheet && (
          <AwaySheet
            key={awaySheet.key}
            businessId={businessId}
            businessSlug={businessSlug}
            role={role}
            stylists={blockable}
            start={awaySheet.start}
            open={awaySheet.open}
            onOpenChange={open =>
              setAwaySheet(current => current && { ...current, open })
            }
          />
        )}
      </Suspense>
    </DashboardLayout>
  );
}
