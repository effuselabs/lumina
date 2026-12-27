import { appUrl } from '@/lib/app-url';
import { inBusinessZone } from '@/lib/email/appointment-time';
import { readSignedId, signId } from '@/lib/security/signed-link';
import { changeableUntil } from './booking-rules';

/**
 * The page where a client moves or cancels their own visit (#84). The link
 * is the only way in, and it opens that visit alone.
 */
export const visitPath = (appointmentId: string) =>
  `/booking/${signId('visit', appointmentId)}`;

/** The visit a link's last part is for, or null when we didn't make it. */
export const visitFromLink = (signed: string) => readSignedId('visit', signed);

export interface ManageVisit {
  link: string;
  /** "Monday, December 7, 9:00 AM", in salon time. */
  until: string;
}

/** What an email says about changing a visit online; nothing once it's late. */
export function manageVisit(
  visit: { id: string; startTime: Date },
  salon: { timezone: string; changeNoticeHours: number | null },
  now: Date = new Date()
): ManageVisit | undefined {
  const until = changeableUntil(visit.startTime, salon);
  if (!until || until <= now) return undefined;
  return {
    link: appUrl(visitPath(visit.id)),
    until: inBusinessZone(until, salon.timezone, 'cccc, LLLL d, h:mm a'),
  };
}
