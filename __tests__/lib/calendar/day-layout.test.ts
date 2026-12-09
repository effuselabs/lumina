import {
  clockLabel,
  columnAt,
  dropStart,
  hueIndex,
  lanes,
  offHours,
  offsetFor,
} from '@/lib/calendar/day-layout';

/**
 * The day view's geometry (#160): where a block sits, which lane it takes
 * beside another, and where a drag lands. A drop that landed a row off would
 * move a client to the wrong time, so this is the part worth pinning down.
 */

const span = { start: 9 * 60, end: 18 * 60 };

describe('dropping a dragged visit', () => {
  it('snaps to the nearest quarter hour, keeping where it was gripped', () => {
    // Gripped 20 minutes below its top, released 4h10m down the grid: the
    // top is at 12:50, which snaps to 12:45.
    expect(dropStart(offsetFor(13 * 60 + 10, span), 20, 45, span)).toBe(
      12 * 60 + 45
    );
  });

  it('keeps the whole visit inside the grid', () => {
    expect(dropStart(-40, 0, 45, span)).toBe(span.start);
    expect(dropStart(offsetFor(17 * 60 + 50, span), 0, 45, span)).toBe(
      17 * 60 + 15
    );
  });

  it('finds the column under the pointer, and none in the gutter', () => {
    const columns = [
      { id: 'mike', left: 56, right: 200 },
      { id: 'emma', left: 200, right: 344 },
    ];
    expect(columnAt(210, columns)).toBe('emma');
    expect(columnAt(20, columns)).toBeNull();
  });
});

describe('lanes', () => {
  it('gives one lane to visits that only touch', () => {
    const placed = lanes([
      { id: 'a', start: 540, end: 600 },
      { id: 'b', start: 600, end: 660 },
    ]);
    expect(placed.get('a')).toEqual({ lane: 0, of: 1 });
    expect(placed.get('b')).toEqual({ lane: 0, of: 1 });
  });

  it('puts overlapping visits side by side, and reuses a lane once free', () => {
    const placed = lanes([
      { id: 'a', start: 540, end: 660 },
      { id: 'b', start: 570, end: 600 },
      { id: 'c', start: 600, end: 630 },
      { id: 'd', start: 700, end: 730 },
    ]);
    expect(placed.get('a')).toEqual({ lane: 0, of: 2 });
    expect(placed.get('b')).toEqual({ lane: 1, of: 2 });
    expect(placed.get('c')).toEqual({ lane: 1, of: 2 });
    expect(placed.get('d')).toEqual({ lane: 0, of: 1 });
  });
});

describe('shading', () => {
  it('shades before, between and after the windows a stylist works', () => {
    expect(
      offHours(
        [
          { start: 600, end: 720 },
          { start: 780, end: 960 },
        ],
        span
      )
    ).toEqual([
      { start: 540, end: 600 },
      { start: 720, end: 780 },
      { start: 960, end: 1080 },
    ]);
  });

  it('shades the whole day for someone not working, and nothing for a full day', () => {
    expect(offHours([], span)).toEqual([span]);
    expect(offHours([span], span)).toEqual([]);
  });
});

it('takes a category’s hue from its place in the salon’s list', () => {
  const categories = ['Brows', 'Hair', 'Nails'];
  expect(hueIndex(categories, 'Hair')).toBe(1);
  expect(hueIndex(categories, 'Unknown')).toBe(3);
});

it('says a time the way the desk would', () => {
  expect(clockLabel(9 * 60)).toBe('9 AM');
  expect(clockLabel(14 * 60 + 30)).toBe('2:30 PM');
  expect(clockLabel(12 * 60)).toBe('12 PM');
});
