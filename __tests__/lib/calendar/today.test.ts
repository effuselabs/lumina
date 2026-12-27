import {
  canSeeTakings,
  gaps,
  hasArrived,
  lengthLabel,
  nowAndNext,
  stylistsDay,
  toFinish,
  todayFigures,
} from '@/lib/calendar/today';
import type { CalendarDay, CalendarVisit } from '@/lib/services/calendar-day';

/**
 * Today's figures (#161), each pinned: the overview used to tell the demo
 * salon it had 502 appointments today, so every number here is counted from
 * the calendar's own day and checked against a day worked out by hand.
 */

const h = (hours: number, minutes = 0) => hours * 60 + minutes;

let counter = 0;
function visit(
  staffId: string,
  start: number,
  end: number,
  change: Partial<CalendarVisit> = {}
): CalendarVisit {
  counter += 1;
  return {
    id: `visit-${counter}`,
    staffId,
    start,
    end,
    parts: [{ staffId, start, end }],
    startTime: '',
    endTime: '',
    status: 'SCHEDULED',
    checkedInAt: null,
    paid: false,
    client: {
      id: null,
      firstName: 'Client',
      lastName: String(counter),
      name: `Client ${counter}`,
      onFile: null,
      phone: null,
      email: null,
    },
    services: [],
    totalPrice: 0,
    notes: null,
    health: null,
    ...change,
  };
}

function dayOf(visits: CalendarVisit[]): CalendarDay {
  return {
    date: '2026-12-09',
    today: '2026-12-09',
    timezone: 'America/Winnipeg',
    salon: { start: h(9), end: h(17) },
    special: null,
    own: null,
    away: [],
    span: { start: h(9), end: h(17) },
    now: null,
    categories: [],
    stylists: [
      // Mike works the whole day; Emma only the afternoon.
      {
        id: 'mike',
        displayName: 'Mike',
        windows: [{ start: h(9), end: h(17) }],
        serviceIds: [],
      },
      {
        id: 'emma',
        displayName: 'Emma',
        windows: [{ start: h(13), end: h(17) }],
        serviceIds: [],
      },
    ],
    visits,
  };
}

// The day at 11:10.
const NOW = h(11, 10);
const done = visit('mike', h(9), h(10), {
  status: 'COMPLETED',
  checkedInAt: '2026-12-09T15:00:00Z',
});
const noShow = visit('mike', h(10), h(10, 30), { status: 'NO_SHOW' });
const inChair = visit('mike', h(11), h(12), {
  checkedInAt: '2026-12-09T17:02:00Z',
});
const late = visit('mike', h(11), h(11, 30), { status: 'CONFIRMED' });
const later = visit('emma', h(14), h(15));
const DAY = dayOf([done, noShow, inChair, late, later]);

describe("today's figures", () => {
  const figures = todayFigures(DAY, NOW);

  it('counts every visit on the day', () => {
    expect(figures.visits).toBe(5);
  });

  it('counts as arrived those checked in, in the chair or done', () => {
    expect(hasArrived(inChair)).toBe(true);
    expect(hasArrived(visit('mike', 0, 1, { status: 'IN_PROGRESS' }))).toBe(
      true
    );
    expect(hasArrived(late)).toBe(false);
    expect(figures.arrived).toBe(2);
  });

  it('counts as still to come only those not here, not over, not no-shows', () => {
    // The late 11:00 is still expected; the no-show and the done visit aren't.
    expect(figures.stillToCome).toBe(2);
  });

  it('adds up the free time left in gaps worth booking', () => {
    // Mike: 12:00–17:00 (the 11:15 start is held until 12:00) = 300 min.
    // Emma: 13:00–14:00 and 15:00–17:00 = 180 min.
    expect(figures.freeMinutes).toBe(480);
  });
});

describe('gaps', () => {
  it('counts the time colour develops as free, and a second stylist’s part as held (#277)', () => {
    const shared = visit('mike', h(12), h(14), {
      parts: [
        { staffId: 'mike', start: h(12), end: h(12, 30) },
        { staffId: 'emma', start: h(13, 30), end: h(14) },
      ],
    });
    expect(gaps(dayOf([shared]), h(12))).toEqual([
      { staffId: 'mike', start: h(12, 30), end: h(17) },
      { staffId: 'emma', start: h(13), end: h(13, 30) },
      { staffId: 'emma', start: h(14), end: h(17) },
    ]);
  });

  it('starts at the next quarter hour, and skips what is held', () => {
    expect(gaps(DAY, NOW)).toEqual([
      { staffId: 'mike', start: h(12), end: h(17) },
      { staffId: 'emma', start: h(13), end: h(14) },
      { staffId: 'emma', start: h(15), end: h(17) },
    ]);
  });

  it('treats a no-show or cancelled-out slot as free again', () => {
    const day = dayOf([visit('mike', h(9), h(17), { status: 'NO_SHOW' })]);
    expect(gaps(day, h(9))).toContainEqual({
      staffId: 'mike',
      start: h(9),
      end: h(17),
    });
  });

  it('leaves out gaps too short to book', () => {
    const day = dayOf([
      visit('mike', h(9), h(10)),
      visit('mike', h(10, 15), h(17)),
    ]);
    expect(gaps(day, h(9)).filter(gap => gap.staffId === 'mike')).toEqual([]);
  });

  it('has nothing once the day is over', () => {
    expect(gaps(DAY, h(17, 30))).toEqual([]);
  });

  it('offers the whole working day before it starts', () => {
    expect(gaps(dayOf([]), h(7))).toEqual([
      { staffId: 'mike', start: h(9), end: h(17) },
      { staffId: 'emma', start: h(13), end: h(17) },
    ]);
  });
});

describe('now and next', () => {
  it('lists who is in the chair and who is next, earliest first', () => {
    expect(nowAndNext(DAY, NOW).map(each => each.id)).toEqual([
      inChair.id,
      late.id,
      later.id,
    ]);
  });
});

describe('My day', () => {
  it("keeps only the stylist's own column and visits", () => {
    const own = stylistsDay(DAY, 'emma');
    expect(own.stylists.map(each => each.id)).toEqual(['emma']);
    expect(own.visits).toEqual([later]);
    expect(todayFigures(own, NOW)).toEqual({
      visits: 1,
      arrived: 0,
      stillToCome: 1,
      freeMinutes: 180,
    });
  });

  it('is empty for someone with no column', () => {
    const none = stylistsDay(DAY, '');
    expect(todayFigures(none, NOW)).toEqual({
      visits: 0,
      arrived: 0,
      stillToCome: 0,
      freeMinutes: 0,
    });
  });
});

describe("who sees the day's takings", () => {
  it('owners and managers always', () => {
    expect(canSeeTakings('OWNER', false)).toBe(true);
    expect(canSeeTakings('MANAGER', false)).toBe(true);
  });

  it('stylists only when the owner turns it on', () => {
    expect(canSeeTakings('STAFF', false)).toBe(false);
    expect(canSeeTakings('STAFF', true)).toBe(true);
  });
});

describe('lengthLabel', () => {
  it('says hours and minutes the way the desk would', () => {
    expect(lengthLabel(0)).toBe('None');
    expect(lengthLabel(45)).toBe('45 min');
    expect(lengthLabel(120)).toBe('2 h');
    expect(lengthLabel(135)).toBe('2 h 15 min');
  });
});

it('lists what is over but not marked done or a no-show, or not paid for (#266, #267)', () => {
  const over = visit('emma', h(9), h(10));
  const arrived = visit('mike', h(9), h(10, 30), { checkedInAt: 'x' });
  const later = visit('emma', h(10), h(12));
  const done = visit('mike', h(8), h(9), { status: 'COMPLETED', paid: true });
  const day = dayOf([later, arrived, over, done]);
  expect(toFinish(day, h(10, 30))).toEqual([arrived, over]);

  // Done early and not paid for: still the desk's to settle (#267).
  const unpaid = visit('mike', h(12), h(13), { status: 'COMPLETED' });
  const paid = { ...unpaid, id: 'paid', paid: true };
  expect(toFinish({ ...day, visits: [unpaid, paid] }, h(10, 30))).toEqual([
    unpaid,
  ]);
});
