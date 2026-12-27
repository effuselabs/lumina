import { appointmentWhen } from '@/lib/email/appointment-time';
import { type BookingEmailData, emailService } from '@/lib/email/email-service';
import { canSendEmail } from '@/lib/email/provider';
import { prisma } from '@/lib/prisma';
import type { ClientNotice, Prisma } from '@prisma/client';
import { countAsReminded } from './reminders';
import { VISIT_TO_EMAIL, clientEmail } from './visit-email';

/**
 * Telling a client the salon moved or cancelled their visit (#226).
 *
 * The desk has a few seconds to undo what it did, and an email can't be taken
 * back, so it waits. What is kept is what the client was last told: when the
 * email is due that is compared with the visit as it is by then. Undone, there
 * is nothing to say; moved twice, one email says where it ended up.
 */

/**
 * Comfortably longer than Undo is on offer (`toastUndo`). A message somebody
 * keeps open past it can still be undone, and the client is then told that.
 */
const WAIT = 60 * 1000;
const RETRY = 5 * 60 * 1000;
/** Then the address, or the email service, isn't going to work. */
const MOST_TRIES = 5;

/** When a client thinks their visit is, and who with. */
interface Told {
  startTime: Date;
  staffId: string;
}

/**
 * Say that a visit has changed. `told` is what its client knew before that,
 * null when it was that the visit is cancelled; it only counts when nothing is
 * owed already. `tell` is false when the desk has told them itself.
 *
 * The change is saved by now, so a failure here never says it wasn't.
 */
export async function oweClientNotice(
  appointmentId: string,
  told: Told | null,
  tell: boolean,
  now: Date = new Date()
): Promise<void> {
  try {
    if (!tell) {
      await prisma.clientNotice.deleteMany({ where: { appointmentId } });
      return;
    }
    // Kept until email is set up, it would be news from weeks ago.
    if (!canSendEmail()) return;
    const due = { dueAt: new Date(now.getTime() + WAIT), tries: 0 };
    await prisma.clientNotice.upsert({
      where: { appointmentId },
      create: {
        appointmentId,
        startTime: told?.startTime ?? null,
        staffId: told?.staffId ?? null,
        ...due,
      },
      update: due,
    });
    // `reminder-timer.ts` finds it if this server restarts first.
    setTimeout(() => {
      sendDueNotices().catch(error =>
        console.error('Clients weren’t told of a change:', error)
      );
    }, WAIT + 500).unref();
  } catch (error) {
    console.error('A client won’t be told of a change:', error);
  }
}

/** The desk has told them, or will. */
export async function withdrawNotice(
  businessId: string,
  appointmentId: string
): Promise<void> {
  await prisma.clientNotice.deleteMany({
    where: { appointmentId, appointment: { businessId } },
  });
}

/** Safe to run at any time and on any server: each is claimed before it goes. */
export async function sendDueNotices(now: Date = new Date()): Promise<number> {
  if (!canSendEmail()) return 0;
  const due = await prisma.clientNotice.findMany({
    where: { dueAt: { lte: now } },
    orderBy: { dueAt: 'asc' },
  });
  let sent = 0;
  for (const notice of due) {
    try {
      if (await settle(notice, now)) sent += 1;
    } catch (error) {
      console.error('A client wasn’t told of a change:', error);
    }
  }
  return sent;
}

const VISIT = {
  ...VISIT_TO_EMAIL,
  status: true,
  checkedInAt: true,
} satisfies Prisma.AppointmentSelect;

type Visit = Prisma.AppointmentGetPayload<{ select: typeof VISIT }>;

type News =
  | { kind: 'cancelled'; told: Told }
  | { kind: 'moved'; told: Told }
  | { kind: 'restored' };

/** What the client doesn't know, or null when there is nothing left to say. */
function newsFor(visit: Visit, told: Told | null, now: Date): News | null {
  if (visit.status === 'CANCELLED') {
    // Nobody needs to hear that this morning's visit is off.
    return told && told.startTime > now ? { kind: 'cancelled', told } : null;
  }
  const coming =
    (visit.status === 'SCHEDULED' || visit.status === 'CONFIRMED') &&
    !visit.checkedInAt &&
    visit.startTime > now;
  if (!coming) return null;
  if (!told) return { kind: 'restored' };
  const same =
    told.startTime.getTime() === visit.startTime.getTime() &&
    told.staffId === visit.staffId;
  return same ? null : { kind: 'moved', told };
}

async function send(
  visit: Visit,
  email: BookingEmailData,
  news: News
): Promise<boolean> {
  if (news.kind === 'restored') {
    return (await emailService.sendAppointmentRestored(email)).success;
  }
  // As they know it, which may be a move or two behind.
  const { startTime, staffId } = news.told;
  const length = visit.endTime.getTime() - visit.startTime.getTime();
  const endTime = new Date(startTime.getTime() + length);
  const when = appointmentWhen({ startTime, endTime }, visit.business.timezone);
  const other =
    staffId === visit.staffId
      ? null
      : await prisma.staff.findFirst({
          where: { id: staffId, businessId: visit.businessId },
          select: { displayName: true },
        });
  const { success } =
    news.kind === 'moved'
      ? await emailService.sendAppointmentMoved(email, {
          ...when,
          staffName: other?.displayName,
        })
      : await emailService.sendAppointmentCancelled({
          ...email,
          ...when,
          staffName: other?.displayName ?? email.staffName,
        });
  return success;
}

/** True when an email went. */
async function settle(notice: ClientNotice, now: Date): Promise<boolean> {
  const { appointmentId, dueAt, tries } = notice;
  const claimed = new Date(now.getTime() + RETRY);
  const { count } = await prisma.clientNotice.updateMany({
    where: { appointmentId, dueAt },
    data: { dueAt: claimed, tries: { increment: 1 } },
  });
  // Another server has it, or the desk has just changed the visit again.
  if (count === 0) return false;

  const visit = await prisma.appointment.findUniqueOrThrow({
    where: { id: appointmentId },
    select: VISIT,
  });
  const told =
    notice.startTime && notice.staffId
      ? { startTime: notice.startTime, staffId: notice.staffId }
      : null;
  const news = newsFor(visit, told, now);
  const email = clientEmail(visit, now);
  const settled = { appointmentId, dueAt: claimed };
  if (!news || !email) {
    await prisma.clientNotice.deleteMany({ where: settled });
    return false;
  }
  if (!(await send(visit, email, news))) {
    if (tries + 1 >= MOST_TRIES) {
      await prisma.clientNotice.deleteMany({ where: settled });
    }
    return false;
  }

  if (news.kind !== 'cancelled') await countAsReminded(visit, now);
  const { count: gone } = await prisma.clientNotice.deleteMany({
    where: settled,
  });
  if (gone === 0) {
    // Changed again while this was on its way: this is what they know now.
    const cancelled = news.kind === 'cancelled';
    await prisma.clientNotice.updateMany({
      where: { appointmentId },
      data: {
        startTime: cancelled ? null : visit.startTime,
        staffId: cancelled ? null : visit.staffId,
      },
    });
  }
  return true;
}
