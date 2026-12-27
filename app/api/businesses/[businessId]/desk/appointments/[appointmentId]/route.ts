import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { canBookAnyTime } from '@/lib/booking/booking-rules';
import { oweClientNotice, withdrawNotice } from '@/lib/services/client-notices';
import {
  VisitError,
  cancelVisit,
  changeVisit,
  checkIn,
  finishVisit,
  moveVisit,
  reinstateVisit,
  reopenVisit,
  undoCheckIn,
} from '@/lib/services/visit-actions';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const quarterHour = z
  .string()
  .regex(/^([01]\d|2[0-3]):(00|15|30|45)$/, 'Times snap to the quarter hour');

/** Seen that someone is booked then, and wants both (#274). */
const over = z.boolean().default(false);

/**
 * Whether to email the client about it (#226). Off when the desk has told
 * them already, and an Undo says what the change it undoes said.
 */
const tell = z.boolean().default(true);

const action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('check-in') }),
  z.object({ action: z.literal('undo-check-in') }),
  z.object({ action: z.literal('finish') }),
  z.object({ action: z.literal('no-show') }),
  z.object({ action: z.literal('reopen'), over }),
  z.object({
    action: z.literal('move'),
    staffId: z.string().cuid(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: quarterHour,
    /** Asked to move outside the stylist's hours. Owners and managers only. */
    anyTime: z.boolean().default(false),
    over,
    tell,
  }),
  z.object({
    action: z.literal('change'),
    staffId: z.string().cuid(),
    services: z
      .array(
        z.object({
          id: z.string().cuid(),
          duration: z
            .number()
            .int()
            .min(5, 'Each service takes at least 5 minutes')
            .max(600, 'Each service takes at most 10 hours'),
          price: z
            .number()
            .min(0)
            .max(10_000, 'Check the prices: one is over $10,000')
            .multipleOf(0.01),
        })
      )
      .min(1, 'Keep at least one service, or cancel the visit')
      .max(10)
      .refine(
        services =>
          new Set(services.map(each => each.id)).size === services.length,
        'Each service can be on a visit once'
      ),
    anyTime: z.boolean().default(false),
    over,
  }),
  z.object({
    action: z.literal('cancel'),
    reason: z.string().trim().max(200).optional(),
    tell,
  }),
  z.object({
    action: z.literal('reinstate'),
    status: z.enum(['SCHEDULED', 'CONFIRMED']).default('SCHEDULED'),
    over,
    tell,
  }),
  z.object({ action: z.literal('no-email') }),
]);

type Params = {
  params: Promise<{ businessId: string; appointmentId: string }>;
};

const refuse = (status: number, userMessage: string, type: string) =>
  NextResponse.json({ error: { type, userMessage } }, { status });

/**
 * PATCH /api/businesses/[businessId]/desk/appointments/[appointmentId] — what
 * staff do to a visit from the calendar (#160): check in, move, change what
 * it is for (#271), cancel, mark done or a no-show (#266), and undo each; and
 * whether its client is emailed about it (#226). One action per request.
 * Anyone on the team may, as with checking in: whoever is at the desk.
 */
export async function PATCH(request: NextRequest, props: Params) {
  const { businessId, appointmentId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const parsed = action.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return refuse(
      400,
      parsed.error.issues[0]?.message ?? 'Check the request',
      'VALIDATION_ERROR'
    );
  }
  const body = parsed.data;

  if ('anyTime' in body && body.anyTime && !canBookAnyTime(access.role)) {
    return refuse(
      403,
      'Only owners and managers can put a visit outside hours.',
      'NOT_ALLOWED'
    );
  }

  if ('over' in body && body.over && !canBookAnyTime(access.role)) {
    return refuse(
      403,
      'Only owners and managers can book over another visit.',
      'NOT_ALLOWED'
    );
  }

  try {
    switch (body.action) {
      case 'check-in': {
        const { checkedInAt } = await checkIn(access.businessId, appointmentId);
        return NextResponse.json({ checkedInAt: checkedInAt.toISOString() });
      }
      case 'undo-check-in':
        await undoCheckIn(access.businessId, appointmentId);
        return NextResponse.json({ checkedInAt: null });
      case 'finish':
      case 'no-show': {
        const outcome = body.action === 'finish' ? 'COMPLETED' : 'NO_SHOW';
        await finishVisit(
          access.businessId,
          appointmentId,
          access.userId,
          outcome
        );
        return NextResponse.json({ status: outcome });
      }
      case 'reopen':
        return NextResponse.json(
          await reopenVisit(
            access.businessId,
            appointmentId,
            access.userId,
            body.over
          )
        );
      case 'change': {
        await changeVisit({
          businessId: access.businessId,
          appointmentId,
          staffId: body.staffId,
          services: body.services,
          anyTime: body.anyTime,
          over: body.over,
        });
        return NextResponse.json({ changed: true });
      }
      case 'move': {
        const { from, to } = await moveVisit({
          businessId: access.businessId,
          appointmentId,
          staffId: body.staffId,
          date: body.date,
          time: body.time,
          anyTime: body.anyTime,
          over: body.over,
        });
        await oweClientNotice(appointmentId, from, body.tell);
        return NextResponse.json({
          from: { ...from, startTime: from.startTime.toISOString() },
          to: {
            ...to,
            startTime: to.startTime.toISOString(),
            endTime: to.endTime.toISOString(),
          },
        });
      }
      case 'cancel': {
        const { previousStatus, from } = await cancelVisit(
          access.businessId,
          appointmentId,
          access.userId,
          body.reason
        );
        await oweClientNotice(appointmentId, from, body.tell);
        return NextResponse.json({ previousStatus });
      }
      case 'reinstate':
        await reinstateVisit(
          access.businessId,
          appointmentId,
          access.userId,
          body.status,
          body.over
        );
        // Last told it was cancelled, unless that email never went.
        await oweClientNotice(appointmentId, null, body.tell);
        return NextResponse.json({ status: body.status });
      case 'no-email':
        await withdrawNotice(access.businessId, appointmentId);
        return NextResponse.json({ emailing: false });
    }
  } catch (error) {
    if (error instanceof VisitError) {
      return refuse(error.status, error.userMessage, error.type);
    }
    console.error('Calendar action failed:', error);
    return refuse(500, 'That didn’t save. Try again.', 'SYSTEM_ERROR');
  }
}
