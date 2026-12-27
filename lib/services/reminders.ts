import { appUrl } from '@/lib/app-url';
import { oneClickPath } from '@/lib/booking/email-choices-link';
import { emailService } from '@/lib/email/email-service';
import { canSendEmail } from '@/lib/email/provider';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { minutesIntoBusinessDay } from './business-time';
import { VISIT_TO_EMAIL, clientEmail } from './visit-email';

/**
 * Reminders, by email, the day before (#195).
 *
 * One pass over every salon, safe to run as often as anything likes and on as
 * many servers: each visit is claimed in the database before its email goes,
 * so it is sent once. `reminder-timer.ts` runs it on the server itself, and
 * `/api/cron/reminders` for a deployment that would rather ask.
 */

const DAY = 24 * 60 * 60 * 1000;
/** On the salon's clock: nobody's phone buzzes at 3 AM. */
const FROM = 8 * 60;
const UNTIL = 21 * 60;
/** Then the address, or the email service, isn't going to work today. */
const MOST_TRIES = 5;

const STILL_COMING = {
  status: { in: ['SCHEDULED', 'CONFIRMED'] },
  checkedInAt: null,
  reminderSentAt: null,
} satisfies Prisma.AppointmentWhereInput;

export interface ReminderRun {
  sent: number;
  failed: number;
}

export async function sendDueReminders(
  now: Date = new Date()
): Promise<ReminderRun> {
  const run = { sent: 0, failed: 0 };
  // Claiming a visit and then having no way to send would use up its tries.
  if (!canSendEmail()) return run;

  const soon = await prisma.appointment.findMany({
    where: {
      ...STILL_COMING,
      startTime: { gt: now, lte: new Date(now.getTime() + DAY) },
      reminderTries: { lt: MOST_TRIES },
      client: { emailReminders: true },
      OR: [
        { clientEmail: { not: null } },
        { client: { email: { not: null } } },
      ],
      business: {
        isActive: true,
        // A salon that never opened online booking has no settings row, and
        // its clients are reminded like anyone's.
        OR: [
          { publicBookingConfig: null },
          { publicBookingConfig: { sendReminderEmail: true } },
        ],
      },
    },
    orderBy: { startTime: 'asc' },
    select: {
      id: true,
      startTime: true,
      createdAt: true,
      business: { select: { timezone: true } },
    },
  });

  for (const { id, startTime, createdAt, business } of soon) {
    // Booked less than a day ahead: the confirmation was the reminder.
    if (startTime.getTime() - createdAt.getTime() <= DAY) continue;
    const clock = minutesIntoBusinessDay(now, business.timezone);
    if (clock < FROM || clock >= UNTIL) continue;
    const sent = await remind(id, startTime, now);
    if (sent !== null) run[sent ? 'sent' : 'failed'] += 1;
  }
  return run;
}

/** Null when another run has it, or it changed since it was found. */
async function remind(
  id: string,
  startTime: Date,
  now: Date
): Promise<boolean | null> {
  const { count } = await prisma.appointment.updateMany({
    where: { ...STILL_COMING, id, startTime },
    data: { reminderSentAt: now, reminderTries: { increment: 1 } },
  });
  if (count === 0) return null;

  let sent = false;
  try {
    const visit = await prisma.appointment.findUniqueOrThrow({
      where: { id },
      select: VISIT_TO_EMAIL,
    });
    const email = clientEmail(visit, now);
    if (email) {
      const result = await emailService.sendReminder(
        email,
        visit.client ? appUrl(oneClickPath(visit.client.id)) : undefined
      );
      sent = result.success;
    }
  } catch (error) {
    console.error('A reminder failed:', error);
  }
  if (!sent) {
    // Given back for the next pass, unless the visit has moved meanwhile.
    await prisma.appointment.updateMany({
      where: { id, reminderSentAt: now },
      data: { reminderSentAt: null },
    });
  }
  return sent;
}

/**
 * Its client has just been emailed the time it is at now, so within a day of
 * it a reminder would only say the same again.
 */
export async function countAsReminded(
  visit: { id: string; startTime: Date },
  now: Date
): Promise<void> {
  if (visit.startTime.getTime() - now.getTime() > DAY) return;
  await prisma.appointment.update({
    where: { id: visit.id },
    data: { reminderSentAt: now },
  });
}
