import type { ClockWindow } from './working-hours';

/**
 * The day view's geometry (#160), kept out of the component so it can be
 * tested: rows of a quarter hour, visits side by side when they overlap, and
 * where a dragged visit lands.
 */

/** The grid's row, and the step a drag snaps to. */
export const ROW_MINUTES = 15;

/** Pixels per minute: a quarter hour is 16px, an hour 64px. */
export const PX_PER_MINUTE = 16 / ROW_MINUTES;

/** Minutes to pixels from the top of the grid. */
export function offsetFor(minutes: number, span: ClockWindow): number {
  return (minutes - span.start) * PX_PER_MINUTE;
}

/** Round to the nearest quarter hour. */
function snap(minutes: number): number {
  return Math.round(minutes / ROW_MINUTES) * ROW_MINUTES;
}

/**
 * Where a visit of `length` minutes starts if it is dropped with the pointer
 * `y` pixels down its column, having been picked up `grip` minutes below its
 * top: on a quarter hour, and inside the grid.
 */
export function dropStart(
  y: number,
  grip: number,
  length: number,
  span: ClockWindow
): number {
  const start = snap(span.start + y / PX_PER_MINUTE - grip);
  return Math.min(Math.max(start, span.start), span.end - length);
}

/** Which column the pointer is over, from the columns' left and right edges. */
export function columnAt(
  x: number,
  columns: { id: string; left: number; right: number }[]
): string | null {
  return (
    columns.find(column => x >= column.left && x < column.right)?.id ?? null
  );
}

/**
 * Side by side where visits overlap in one column (a double booking made
 * outside the rules, or a walk-in squeezed in): each gets a lane, and every
 * visit in an overlapping cluster knows how many lanes the cluster has.
 */
export function lanes<T extends { id: string; start: number; end: number }>(
  visits: T[]
): Map<string, { lane: number; of: number }> {
  const placed = new Map<string, { lane: number; of: number }>();
  const sorted = [...visits].sort((a, b) => a.start - b.start || b.end - a.end);
  let cluster: { id: string; lane: number }[] = [];
  let clusterEnd = -Infinity;
  let laneEnds: number[] = [];

  const close = () => {
    const of = laneEnds.length;
    for (const member of cluster)
      placed.set(member.id, { lane: member.lane, of });
    cluster = [];
    laneEnds = [];
  };

  for (const visit of sorted) {
    if (visit.start >= clusterEnd) close();
    let lane = laneEnds.findIndex(end => end <= visit.start);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(visit.end);
    } else {
      laneEnds[lane] = visit.end;
    }
    cluster.push({ id: visit.id, lane });
    clusterEnd = Math.max(clusterEnd, visit.end);
  }
  close();
  return placed;
}

/** The parts of the grid a stylist isn't working: what the grid shades. */
export function offHours(
  windows: ClockWindow[],
  span: ClockWindow
): ClockWindow[] {
  const gaps: ClockWindow[] = [];
  let cursor = span.start;
  for (const window of windows) {
    if (window.start > cursor) gaps.push({ start: cursor, end: window.start });
    cursor = Math.max(cursor, window.end);
  }
  if (cursor < span.end) gaps.push({ start: cursor, end: span.end });
  return gaps.filter(gap => gap.end > span.start && gap.start < span.end);
}

/** The eight category hues, by a category's place in the salon's list. */
export function hueIndex(categories: string[], category: string): number {
  const at = categories.indexOf(category);
  return (at < 0 ? categories.length : at) % 8;
}

/** "9 AM", "2:30 PM": a clock time as the grid and the panel say it. */
export function clockLabel(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  const suffix = hour < 12 ? 'AM' : 'PM';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return minute === 0
    ? `${twelve} ${suffix}`
    : `${twelve}:${String(minute).padStart(2, '0')} ${suffix}`;
}
