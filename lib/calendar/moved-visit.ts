import type { CalendarVisit } from '@/lib/services/calendar-day';

/**
 * A visit put at `start` on another stylist's column: its parts keep their
 * lengths and gaps, and a second stylist's stay theirs, as the server moves
 * them (`moveParts` in lib/services/visit-parts.ts).
 */
export function movedVisit(
  visit: Pick<CalendarVisit, 'staffId' | 'start' | 'end' | 'parts'>,
  to: { staffId: string; start: number }
) {
  const by = to.start - visit.start;
  return {
    staffId: to.staffId,
    start: to.start,
    end: visit.end + by,
    parts: visit.parts.map(part => ({
      staffId: part.staffId === visit.staffId ? to.staffId : part.staffId,
      start: part.start + by,
      end: part.end + by,
    })),
  };
}
