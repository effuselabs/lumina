'use client';

import {
  PX_PER_MINUTE,
  ROW_MINUTES,
  clockLabel,
  columnAt,
  dropStart,
  hueIndex,
  lanes,
  offHours,
  offsetFor,
} from '@/lib/calendar/day-layout';
import { AWAY_NAMES } from '@/lib/calendar/time-away';
import { withinWindows } from '@/lib/calendar/working-hours';
import type {
  CalendarDay,
  CalendarPart,
  CalendarVisit,
} from '@/lib/services/calendar-day';
import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * The eight category hues as whole class names, so Tailwind finds them: the
 * 3px bar in the hue, on a tint of it (10% light, 14% dark).
 */
const HUES = [
  { bar: 'bg-hue-rose', tint: 'bg-hue-rose/10 dark:bg-hue-rose/14' },
  { bar: 'bg-hue-clay', tint: 'bg-hue-clay/10 dark:bg-hue-clay/14' },
  { bar: 'bg-hue-sage', tint: 'bg-hue-sage/10 dark:bg-hue-sage/14' },
  { bar: 'bg-hue-jade', tint: 'bg-hue-jade/10 dark:bg-hue-jade/14' },
  { bar: 'bg-hue-lagoon', tint: 'bg-hue-lagoon/10 dark:bg-hue-lagoon/14' },
  { bar: 'bg-hue-sky', tint: 'bg-hue-sky/10 dark:bg-hue-sky/14' },
  { bar: 'bg-hue-iris', tint: 'bg-hue-iris/10 dark:bg-hue-iris/14' },
  { bar: 'bg-hue-orchid', tint: 'bg-hue-orchid/10 dark:bg-hue-orchid/14' },
] as const;

/** What a finished visit has instead of its tint: an outline. */
const DONE = 'border-line-strong rounded-md border';

export function hueFor(day: CalendarDay, visit: CalendarVisit) {
  return HUES[hueIndex(day.categories, visit.services[0]?.category ?? '')];
}

/** Where a drop would put a visit. */
export interface Drop {
  visitId: string;
  staffId: string;
  start: number;
  /** Outside the stylist's hours there. */
  outside: boolean;
  /** The stylist there doesn't do every service in the visit. */
  unable: boolean;
}

type DayAway = CalendarDay['away'][number];

/** What it's called to this viewer; others see only that they're away. */
const awayName = (away: DayAway | undefined) =>
  away?.kind ? AWAY_NAMES[away.kind] : 'Away';

/** A part of a visit, drawn in its stylist's column. */
interface Block extends CalendarPart {
  id: string;
  visit: CalendarVisit;
}

interface Drag {
  visit: CalendarVisit;
  /** Minutes after the visit's start where it was picked up. */
  grip: number;
  columns: { id: string; left: number; right: number }[];
  top: number;
  target: Drop;
}

/** Lift after this much movement with a mouse or pen. */
const LIFT_PX = 4;
/** Or after this long held still with a finger, so a swipe still scrolls. */
const PRESS_MS = 350;

const isMovable = (visit: CalendarVisit) =>
  visit.status === 'SCHEDULED' ||
  visit.status === 'CONFIRMED' ||
  visit.status === 'IN_PROGRESS';

/**
 * The day, a column per stylist (#160): quarter-hour rows, the hours each
 * stylist isn't working shaded, the gold now-line, and the visits in their
 * category's tint. A visit is a button (open it) that can also be picked up
 * and dropped on another time or stylist; an empty quarter hour books into
 * it. The grid scrolls inside itself, so the stylists' names and the hours
 * stay in view.
 */
export function DayGrid({
  day,
  now,
  arrived,
  onOpen,
  onEmpty,
  onAway,
  onDrop,
}: {
  day: CalendarDay;
  /** Minutes past midnight, when the day is today. */
  now: number | null;
  /** Visits checked in this session: they play the sweep once. */
  arrived: ReadonlySet<string>;
  onOpen: (visit: CalendarVisit) => void;
  onEmpty: (staffId: string, start: number) => void;
  onAway: (away: DayAway) => void;
  onDrop: (drop: Drop) => void;
}) {
  const { span, away } = day;
  const height = (span.end - span.start) * PX_PER_MINUTE;
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  dragRef.current = drag;
  // A click straight after a drop is the drop's, not an open.
  const justDropped = useRef(false);

  const hours = useMemo(() => {
    const marks: number[] = [];
    for (let at = span.start; at < span.end; at += 60) marks.push(at);
    return marks;
  }, [span.start, span.end]);

  const byStylist = useMemo(() => {
    const columns = new Map<string, Block[]>();
    for (const stylist of day.stylists) columns.set(stylist.id, []);
    for (const visit of day.visits) {
      visit.parts.forEach((part, index) =>
        columns
          .get(part.staffId)
          ?.push({ ...part, id: `${visit.id}-${index}`, visit })
      );
    }
    return columns;
  }, [day]);

  // Open on now, or on the first visit, rather than at the top of the day.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    const node = scroller.current;
    if (!node || opened.current === day.date) return;
    opened.current = day.date;
    const focus = now ?? day.visits[0]?.start ?? span.start;
    node.scrollTop = Math.max(0, offsetFor(focus, span) - 96);
    // Said on the grid once it has moved: a test that measures a visit
    // before this measures where it was (e2e/calendar.spec.ts).
    node.dataset.opened = day.date;
  }, [day.date, day.visits, now, span]);

  // While a finger drags, the page must not scroll under it.
  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const hold = (event: TouchEvent) => {
      if (dragRef.current) event.preventDefault();
    };
    node.addEventListener('touchmove', hold, { passive: false });
    return () => node.removeEventListener('touchmove', hold);
  }, []);

  const measure = () =>
    [
      ...(scroller.current?.querySelectorAll<HTMLElement>('[data-column]') ??
        []),
    ].map(column => {
      const rect = column.getBoundingClientRect();
      return {
        id: column.dataset.column ?? '',
        left: rect.left,
        right: rect.right,
        top: rect.top,
      };
    });

  const targetAt = (
    current: Pick<Drag, 'visit' | 'grip' | 'columns' | 'top'>,
    x: number,
    y: number
  ): Drop => {
    const { visit } = current;
    const length = visit.end - visit.start;
    const staffId = columnAt(x, current.columns) ?? visit.staffId;
    const start = dropStart(y - current.top, current.grip, length, span);
    const stylist = day.stylists.find(person => person.id === staffId);
    return {
      visitId: visit.id,
      staffId,
      start,
      outside:
        !stylist || !withinWindows(stylist.windows, start, start + length),
      unable:
        !stylist ||
        !visit.services.every(service =>
          stylist.serviceIds.includes(service.id)
        ),
    };
  };

  const pickUp = (
    { visit, start }: Block,
    event: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (!isMovable(visit) || event.button !== 0) return;
    const block = event.currentTarget;
    const origin = { x: event.clientX, y: event.clientY };
    const pointerId = event.pointerId;
    const touch = event.pointerType === 'touch';
    let last = origin;
    let lifted = false;
    let timer: number | undefined;

    const lift = () => {
      const columns = measure();
      const column = columns.find(each => each.id === visit.staffId);
      if (!column) return;
      lifted = true;
      const grip =
        (origin.y - block.getBoundingClientRect().top) / PX_PER_MINUTE +
        (start - visit.start);
      const base = { visit, grip, columns, top: column.top };
      try {
        block.setPointerCapture(pointerId);
      } catch {
        // The pointer has already gone; the move and up handlers still run.
      }
      setDrag({ ...base, target: targetAt(base, last.x, last.y) });
    };

    const move = (moved: PointerEvent) => {
      if (moved.pointerId !== pointerId) return;
      last = { x: moved.clientX, y: moved.clientY };
      if (!lifted) {
        const distance = Math.hypot(last.x - origin.x, last.y - origin.y);
        if (touch) {
          // Moving before the press settles is a scroll.
          if (distance > LIFT_PX * 2) finish();
        } else if (distance > LIFT_PX) {
          lift();
        }
        return;
      }
      setDrag(current =>
        current
          ? { ...current, target: targetAt(current, last.x, last.y) }
          : null
      );
    };

    const up = (released: PointerEvent) => {
      if (released.pointerId !== pointerId) return;
      const current = dragRef.current;
      finish();
      if (!lifted || !current) return;
      justDropped.current = true;
      window.setTimeout(() => (justDropped.current = false), 0);
      const { target } = current;
      if (target.staffId !== visit.staffId || target.start !== visit.start) {
        onDrop(target);
      }
    };

    const cancel = (event: KeyboardEvent | PointerEvent) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
      finish();
    };

    function finish() {
      window.clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', cancel);
      setDrag(null);
    }

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', cancel);
    if (touch) timer = window.setTimeout(lift, PRESS_MS);
  };

  // Eight fit across a 1440px screen; a phone shows two and the edge of a
  // third, so it is plain there are more (#275).
  const count = Math.max(day.stylists.length, 1);
  const columns = `3.5rem repeat(${count}, minmax(8.5rem, 1fr))`;

  return (
    <div
      ref={scroller}
      className="border-line bg-surface relative max-h-[calc(100dvh-13rem)] min-h-96 overflow-auto overscroll-contain rounded-lg border"
      data-calendar-grid
    >
      <div
        className="grid"
        style={{
          gridTemplateColumns: columns,
          minWidth: `${3.5 + count * 8.5}rem`,
        }}
      >
        {/* The stylists, across the top. */}
        <div className="bg-surface border-line sticky top-0 left-0 z-30 border-b" />
        {day.stylists.map(stylist => (
          <div
            key={stylist.id}
            className="bg-surface border-line text-ink-strong sticky top-0 z-20 flex h-12 min-w-0 items-center gap-2 border-b border-l px-2.5 text-sm font-semibold"
          >
            <span
              aria-hidden="true"
              className="bg-surface-sunken text-ink-soft flex size-7 shrink-0 items-center justify-center rounded-full text-xs"
            >
              {initials(stylist.displayName)}
            </span>
            <span className="truncate">{stylist.displayName}</span>
            {stylist.windows.length === 0 && (
              <span className="text-ink-muted ml-auto text-xs font-normal">
                {away.some(each => each.staffId === stylist.id && each.allDay)
                  ? awayName(
                      away.find(
                        each => each.staffId === stylist.id && each.allDay
                      )
                    )
                  : 'Off'}
              </span>
            )}
          </div>
        ))}

        {/* The hours, down the side. */}
        <div
          className="bg-surface sticky left-0 z-10"
          style={{ height }}
          aria-hidden="true"
        >
          {hours.map(at => (
            <span
              key={at}
              className="text-ink-muted absolute right-2 -translate-y-1/2 text-[0.6875rem] tabular-nums first:translate-y-0.5"
              style={{ top: offsetFor(at, span) }}
            >
              {clockLabel(at)}
            </span>
          ))}
        </div>

        {day.stylists.map(stylist => {
          const blocks = byStylist.get(stylist.id) ?? [];
          const placed = lanes(blocks);
          return (
            <div
              key={stylist.id}
              data-column={stylist.id}
              role="group"
              aria-label={`${stylist.displayName}’s day`}
              className="border-line relative border-l"
              style={{ height }}
            >
              {/* Hour and half-hour rules. */}
              {hours.map(at => (
                <div
                  key={at}
                  aria-hidden="true"
                  className="border-line-soft pointer-events-none absolute inset-x-0 border-t"
                  style={{ top: offsetFor(at, span) }}
                />
              ))}
              {offHours(stylist.windows, span).map(gap => (
                <div
                  key={gap.start}
                  aria-hidden="true"
                  data-off-hours
                  className="bg-surface-sunken dark:bg-canvas pointer-events-none absolute inset-x-0"
                  style={{
                    top: offsetFor(gap.start, span),
                    height: (gap.end - gap.start) * PX_PER_MINUTE,
                  }}
                />
              ))}
              <EmptySlots
                span={span}
                name={stylist.displayName}
                onPick={start => onEmpty(stylist.id, start)}
              />
              {away
                .filter(each => each.staffId === stylist.id)
                .map(each => (
                  <AwayBlock
                    key={each.id}
                    away={each}
                    span={span}
                    stylist={stylist.displayName}
                    onClick={() => onAway(each)}
                  />
                ))}
              {blocks.map(block => (
                <VisitBlock
                  key={block.id}
                  day={day}
                  block={block}
                  lane={placed.get(block.id) ?? { lane: 0, of: 1 }}
                  stylist={stylist.displayName}
                  now={now}
                  sweep={arrived.has(block.visit.id)}
                  lifted={drag?.visit.id === block.visit.id}
                  onPointerDown={event => pickUp(block, event)}
                  onClick={() => {
                    if (!justDropped.current) onOpen(block.visit);
                  }}
                />
              ))}
              {drag && drag.target.staffId === stylist.id && (
                <DropGhost day={day} drag={drag} />
              )}
            </div>
          );
        })}
      </div>

      {now !== null && now >= span.start && now <= span.end && (
        <NowLine top={offsetFor(now, span) + 48} label={clockLabel(now)} />
      )}
    </div>
  );
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0] ?? '')
    .join('')
    .toUpperCase();
}

/**
 * Every quarter hour, as a button that books into it. Invisible until
 * hovered or focused; tabbing through them is slow, so the column's New
 * appointment button and ⌘K stay the keyboard's way in.
 */
function EmptySlots({
  span,
  name,
  onPick,
}: {
  span: CalendarDay['span'];
  name: string;
  onPick: (start: number) => void;
}) {
  const rows: number[] = [];
  for (let at = span.start; at < span.end; at += ROW_MINUTES) rows.push(at);
  return (
    <>
      {rows.map(at => (
        <button
          key={at}
          type="button"
          tabIndex={-1}
          aria-label={`Book ${name} at ${clockLabel(at)}`}
          onClick={() => onPick(at)}
          className="hover:bg-surface-raised focus-visible:outline-focus absolute inset-x-0 z-0 rounded-sm opacity-60 focus-visible:outline-2"
          style={{ top: offsetFor(at, span), height: 16 }}
        />
      ))}
    </>
  );
}

/**
 * Time off the board (#270): hatched like a crossed-out line in a paper
 * book, under any visit still booked in it. A button for whoever may change
 * it; for anyone else the quarter hours behind it still answer.
 */
function AwayBlock({
  away,
  span,
  stylist,
  onClick,
}: {
  away: DayAway;
  span: CalendarDay['span'];
  stylist: string;
  onClick: () => void;
}) {
  const start = Math.max(away.start, span.start);
  const end = Math.min(away.end, span.end);
  if (end <= start) return null;
  const height = (end - start) * PX_PER_MINUTE - 2;
  const look = {
    className:
      'border-line-strong text-ink-soft absolute inset-x-0.5 flex items-start overflow-hidden rounded-md border border-dashed text-left text-[0.6875rem] leading-tight',
    style: {
      top: offsetFor(start, span) + 1,
      height,
      backgroundImage:
        'repeating-linear-gradient(135deg, var(--ui-line) 0 1px, transparent 1px 7px)',
    },
  };
  const words = (
    <span
      className={cn(
        'bg-surface-sunken dark:bg-canvas max-w-full truncate rounded-br-md px-2',
        height > 24 && 'py-1'
      )}
    >
      <span className="font-medium">{awayName(away)}</span>
      {away.note && `: ${away.note}`}
      <span className="sr-only">
        , {stylist}
        {away.allDay
          ? ', all day'
          : `, ${clockLabel(away.start)} to ${clockLabel(away.end)}`}
      </span>
    </span>
  );
  return away.mine ? (
    <button
      type="button"
      data-away={away.id}
      onClick={onClick}
      {...look}
      className={cn(
        look.className,
        'hover:border-ink-soft focus-visible:outline-focus focus-visible:outline-2'
      )}
    >
      {words}
    </button>
  ) : (
    <div
      data-away={away.id}
      {...look}
      className={cn(look.className, 'pointer-events-none')}
    >
      {words}
    </div>
  );
}

function VisitBlock({
  day,
  block: { visit, start, end },
  lane,
  stylist,
  now,
  sweep,
  lifted,
  onPointerDown,
  onClick,
}: {
  day: CalendarDay;
  block: Block;
  lane: { lane: number; of: number };
  stylist: string;
  now: number | null;
  sweep: boolean;
  lifted: boolean;
  onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
  onClick: () => void;
}) {
  const hue = hueFor(day, visit);
  const height = (end - start) * PX_PER_MINUTE - 2;
  const finished = visit.status === 'COMPLETED' || visit.status === 'NO_SHOW';
  // Once it's over, how it went is what matters, not that they came.
  const arrived = Boolean(visit.checkedInAt) && !finished;
  // Beside another visit there is room for the name or the word, not both.
  const narrow = lane.of > 1;
  const inProgress = now !== null && now >= start && now < end && !finished;
  const services = visit.services.map(service => service.name).join(', ');
  const time = `${clockLabel(start)}–${clockLabel(end)}`;

  return (
    <button
      type="button"
      data-visit={visit.id}
      data-arrived={arrived || undefined}
      onPointerDown={onPointerDown}
      onClick={onClick}
      className={cn(
        'group/visit bg-surface text-ink-strong focus-visible:outline-focus absolute z-[1] flex touch-manipulation flex-col overflow-hidden rounded-md text-left text-xs leading-tight select-none focus-visible:outline-2 focus-visible:outline-offset-1',
        'transition-[opacity,box-shadow] duration-(--duration-fast)',
        lifted && 'opacity-40',
        inProgress && 'shadow-[0_0_0_1px_var(--ui-gold)]'
      )}
      style={{
        top: offsetFor(start, day.span) + 1,
        height,
        left: `calc(${(lane.lane / lane.of) * 100}% + 2px)`,
        width: `calc(${100 / lane.of}% - 4px)`,
      }}
    >
      {/* The tint on a solid base, so the rules and shading stay behind.
          A finished visit gives its tint up instead of fading: faded words
          fell to 2.4:1 (#279). */}
      <span
        aria-hidden="true"
        className={cn('absolute inset-0', finished ? DONE : hue.tint)}
      />
      {/* Checked in: the success tint sweeps across, under the words. */}
      {arrived && (
        <span
          aria-hidden="true"
          className={cn(
            'bg-tint-success absolute inset-0 origin-left',
            sweep && 'animate-sweep motion-reduce:animate-none'
          )}
        />
      )}
      <span
        aria-hidden="true"
        className={cn('absolute inset-y-0 left-0 w-[3px]', hue.bar)}
      />
      <span className="relative flex min-w-0 flex-col gap-0.5 py-1 pr-1.5 pl-2.5">
        <span className="flex items-center gap-1.5">
          <span
            className={cn(
              'truncate',
              finished ? 'text-ink-soft font-medium' : 'font-semibold',
              visit.status === 'NO_SHOW' && 'line-through'
            )}
          >
            {visit.client.name}
          </span>
          {arrived && (
            <span className="text-ink-success ml-auto flex shrink-0 items-center gap-1 text-[0.6875rem] font-medium">
              <span
                aria-hidden="true"
                className="bg-ink-success size-1.5 rounded-full"
              />
              <span className={cn(narrow && 'sr-only')}>Arrived</span>
            </span>
          )}
          {finished && (
            <span className="text-ink-soft ml-auto flex shrink-0 items-center gap-0.5 text-[0.6875rem] font-medium">
              {visit.status === 'COMPLETED' && (
                <Check className="size-3" aria-hidden="true" />
              )}
              <span className={cn(narrow && 'sr-only')}>
                {visit.status === 'COMPLETED' ? 'Done' : 'No-show'}
              </span>
            </span>
          )}
        </span>
        {/* What a short block has no room to show is still read out, so
            the button's name is its words in the order they are seen
            (axe's label-content-name-mismatch: a separate aria-label read
            "9:00 AM to 10:00 AM" where the block said "9:00 AM–10:00 AM"). */}
        <span className={height > 30 ? 'text-ink-soft truncate' : 'sr-only'}>
          <span className="sr-only">, </span>
          {services}
        </span>
        <span
          className={
            height > 46 ? 'text-ink-muted truncate tabular-nums' : 'sr-only'
          }
        >
          <span className="sr-only">, </span>
          {time}
        </span>
        <span className="sr-only">, with {stylist}</span>
      </span>
    </button>
  );
}

/** Where the lifted visit would land: in its tint, lit, with the new time. */
function DropGhost({ day, drag }: { day: CalendarDay; drag: Drag }) {
  const { visit, target } = drag;
  const hue = hueFor(day, visit);
  const length = visit.end - visit.start;
  return (
    <div
      aria-hidden="true"
      data-drop-ghost
      className={cn(
        'border-line-strong bg-surface-raised shadow-lit text-ink-strong pointer-events-none absolute inset-x-0.5 z-20 overflow-hidden rounded-md border text-xs',
        'ease-snappy transition-[top] duration-(--duration-slow) motion-reduce:transition-none',
        (target.outside || target.unable) && 'border-dashed'
      )}
      style={{
        top: offsetFor(target.start, day.span) + 1,
        height: length * PX_PER_MINUTE - 2,
      }}
    >
      <span className={cn('absolute inset-0', hue.tint)} />
      <span className={cn('absolute inset-y-0 left-0 w-[3px]', hue.bar)} />
      <span className="relative block py-1 pr-1.5 pl-2.5">
        <span className="block truncate font-semibold">
          {visit.client.name}
        </span>
        <span className="text-ink-soft tabular-nums">
          {clockLabel(target.start)}
          {target.unable
            ? ' · doesn’t do this'
            : target.outside
              ? ' · outside hours'
              : ''}
        </span>
      </span>
    </div>
  );
}

/**
 * The gold now-line (signature moment 1): 2px of gold with its glow, a dot
 * and the time at the gutter. Apart from the primary button, the only gold on
 * the screen, so "now" reads from across the salon.
 */
function NowLine({ top, label }: { top: number; label: string }) {
  return (
    <div
      aria-hidden="true"
      data-now-line
      className="pointer-events-none absolute right-0 left-0 z-[15]"
      style={{ top }}
    >
      <div className="bg-gold absolute right-0 left-14 h-0.5 -translate-y-1/2 shadow-[0_0_12px_color-mix(in_oklch,var(--ui-gold)_55%,transparent)]" />
      <div className="bg-gold absolute left-[3.25rem] size-2 -translate-y-1/2 rounded-full" />
      <span className="text-ink-gold bg-surface absolute left-0 w-12 -translate-y-1/2 pr-1 text-right text-[0.6875rem] font-semibold tabular-nums">
        {label}
      </span>
    </div>
  );
}
