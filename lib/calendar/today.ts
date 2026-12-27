import type { BusinessRole } from '@prisma/client';
import type { ClockWindow } from '@/lib/calendar/working-hours';
import type { CalendarDay, CalendarVisit } from '@/lib/services/calendar-day';

/**
 * Today and My day (#161): what the salon's day adds up to so far, read from
 * the same day the calendar draws (`calendarDay`), so the two can never
 * disagree. Every time is minutes past the salon's midnight.
 */

/** The shortest gap worth offering: a fringe or brow tidy fits in it. */
const SHORTEST_GAP = 30;
const QUARTER = 15;

/** Statuses that still hold the stylist's time: the rest leave it free. */
const HOLDING = new Set(['SCHEDULED', 'CONFIRMED', 'IN_PROGRESS']);

/** In the chair or done: they came. */
export function hasArrived(visit: CalendarVisit): boolean {
  return (
    visit.checkedInAt !== null ||
    visit.status === 'IN_PROGRESS' ||
    visit.status === 'COMPLETED'
  );
}

export interface TodayFigures {
  /** Every visit on the day that wasn't cancelled. */
  visits: number;
  arrived: number;
  /** Not here yet, and not over or marked a no-show. */
  stillToCome: number;
  /** Bookable minutes left, in gaps of SHORTEST_GAP or more. */
  freeMinutes: number;
}

export interface Gap extends ClockWindow {
  staffId: string;
}

/** Up to the next quarter hour: the desk books on quarters. */
function nextQuarter(minute: number): number {
  return Math.ceil(minute / QUARTER) * QUARTER;
}

/**
 * Each stylist's working time from `now` on that nothing holds, in gaps of
 * at least SHORTEST_GAP.
 */
function freeTime(day: CalendarDay, now: number): Gap[] {
  const from = nextQuarter(now);
  const found: Gap[] = [];
  for (const stylist of day.stylists) {
    const held = day.visits
      .filter(visit => HOLDING.has(visit.status))
      .flatMap(visit => visit.parts)
      .filter(part => part.staffId === stylist.id)
      .sort((a, b) => a.start - b.start);
    for (const window of stylist.windows) {
      let cursor = Math.max(window.start, from);
      for (const part of held) {
        if (part.end <= cursor || part.start >= window.end) continue;
        if (part.start - cursor >= SHORTEST_GAP) {
          found.push({ staffId: stylist.id, start: cursor, end: part.start });
        }
        cursor = Math.max(cursor, part.end);
      }
      if (window.end - cursor >= SHORTEST_GAP) {
        found.push({ staffId: stylist.id, start: cursor, end: window.end });
      }
    }
  }
  return found;
}

/** The free time worth offering, earliest first. */
export function gaps(day: CalendarDay, now: number): Gap[] {
  return freeTime(day, now).sort(
    (a, b) => a.start - b.start || a.staffId.localeCompare(b.staffId)
  );
}

/** Not here yet, not over, not marked a no-show. */
function stillToCome(visit: CalendarVisit, now: number): boolean {
  return !hasArrived(visit) && visit.status !== 'NO_SHOW' && visit.end > now;
}

export function todayFigures(day: CalendarDay, now: number): TodayFigures {
  return {
    visits: day.visits.length,
    arrived: day.visits.filter(hasArrived).length,
    stillToCome: day.visits.filter(visit => stillToCome(visit, now)).length,
    freeMinutes: freeTime(day, now).reduce(
      (sum, gap) => sum + gap.end - gap.start,
      0
    ),
  };
}

/**
 * Who is in the chair now, then who is next: visits not yet over, unless
 * they're done or a no-show, earliest first.
 */
export function nowAndNext(day: CalendarDay, now: number): CalendarVisit[] {
  return day.visits
    .filter(
      visit =>
        visit.end > now &&
        visit.status !== 'COMPLETED' &&
        visit.status !== 'NO_SHOW'
    )
    .sort((a, b) => a.start - b.start);
}

/**
 * Over, and nobody has said how it went (#266), or done and not paid for
 * (#267): the desk settles each, so the day's record is right before the
 * till closes.
 */
export function toFinish(day: CalendarDay, now: number): CalendarVisit[] {
  return day.visits
    .filter(visit =>
      visit.status === 'COMPLETED'
        ? !visit.paid
        : visit.end <= now && HOLDING.has(visit.status)
    )
    .sort((a, b) => a.start - b.start);
}

/** One stylist's share of the day, for My day. */
export function stylistsDay(day: CalendarDay, staffId: string): CalendarDay {
  return {
    ...day,
    stylists: day.stylists.filter(stylist => stylist.id === staffId),
    away: day.away.filter(each => each.staffId === staffId),
    visits: day.visits.filter(visit =>
      visit.parts.some(part => part.staffId === staffId)
    ),
  };
}

/**
 * Owners and managers see the day's takings; stylists only when the owner
 * has turned it on.
 */
export function canSeeTakings(
  role: BusinessRole,
  showTakingsToStaff: boolean
): boolean {
  return role === 'OWNER' || role === 'MANAGER' || showTakingsToStaff;
}

/** "2 h 15 min", "45 min", "None". */
export function lengthLabel(minutes: number): string {
  if (minutes <= 0) return 'None';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}
