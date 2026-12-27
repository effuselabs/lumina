/**
 * @jest-environment node
 */
import { movedVisit } from '@/lib/calendar/moved-visit';
import { claimSlot } from '@/lib/services/staff-schedule-lock';
import { moveParts } from '@/lib/services/visit-parts';
import type { Prisma } from '@prisma/client';

/** A visit in parts (#277): colour, a gap while it develops, then a cut. */

const at = (time: string) => new Date(`2026-12-28T${time}:00Z`);
const COLOUR_THEN_CUT = [
  { staffId: 'mia', startTime: at('10:00'), endTime: at('10:30') },
  { staffId: 'sam', startTime: at('11:15'), endTime: at('12:00') },
];

describe('moving the parts of a visit', () => {
  it('keeps their lengths and the gap between them', () => {
    expect(moveParts(COLOUR_THEN_CUT, { startTime: at('13:00') })).toEqual([
      { staffId: 'mia', startTime: at('13:00'), endTime: at('13:30') },
      { staffId: 'sam', startTime: at('14:15'), endTime: at('15:00') },
    ]);
  });

  it('gives only the moved stylist’s parts to someone else', () => {
    const moved = moveParts(COLOUR_THEN_CUT, {
      startTime: at('10:00'),
      from: 'mia',
      to: 'kit',
    });
    expect(moved.map(part => part.staffId)).toEqual(['kit', 'sam']);
  });

  it('lets the last part take a new finish', () => {
    const [first, last] = moveParts(COLOUR_THEN_CUT, {
      startTime: at('10:00'),
      endTime: at('12:30'),
    });
    expect(first).toEqual(COLOUR_THEN_CUT[0]);
    expect(last).toEqual({ ...COLOUR_THEN_CUT[1], endTime: at('12:30') });
  });

  it('is what the calendar shows before the server answers', () => {
    const visit = {
      staffId: 'mia',
      start: 600,
      end: 720,
      parts: [
        { staffId: 'mia', start: 600, end: 630 },
        { staffId: 'sam', start: 675, end: 720 },
      ],
    };
    expect(movedVisit(visit, { staffId: 'kit', start: 780 })).toEqual({
      staffId: 'kit',
      start: 780,
      end: 900,
      parts: [
        { staffId: 'kit', start: 780, end: 810 },
        { staffId: 'sam', start: 855, end: 900 },
      ],
    });
  });
});

it('locks every stylist a visit needs, once each and in one order', async () => {
  const locked: string[] = [];
  const tx = {
    $executeRaw: async (_sql: unknown, staffId: string) => locked.push(staffId),
    appointmentPart: { findFirst: async () => null },
  } as unknown as Prisma.TransactionClient;
  const parts = [...COLOUR_THEN_CUT, ...COLOUR_THEN_CUT].reverse();
  expect(await claimSlot(tx, { businessId: 'salon', parts })).toBe(true);
  expect(locked).toEqual(['mia', 'sam']);
});
