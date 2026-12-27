import { formatDuration, formatMoney } from '@/lib/booking/booking-format';
import type { ManageVisit } from '@/lib/booking/visit-link';
import {
  type SalonPolicies,
  writtenPolicies,
} from '@/lib/booking/salon-policies';
import { type Detail, detailsText } from './frame';

/** Where an appointment was before a move, in salon time. */
export interface PreviousVisit {
  appointmentDate: string;
  appointmentTime: string;
  /** When it was with someone else. */
  staffName?: string;
}

/**
 * Why the client is hearing from us. A confirmation by default; a move carries
 * where the appointment was, so the client can see what changed.
 */
export type AppointmentNotice =
  | { kind: 'confirmed' }
  | { kind: 'moved'; previous: PreviousVisit }
  | { kind: 'cancelled' }
  /** It was cancelled, they were told so, and it is on after all. */
  | { kind: 'restored' }
  | { kind: 'reminder' };

/** One appointment, as its client is told about it. Times in salon time. */
export interface AppointmentEmailData {
  businessName: string;
  serviceName: string;
  staffName: string;
  appointmentDate: string;
  appointmentTime: string;
  duration: number;
  price: number;
  /** The salon's currency, an ISO 4217 code. */
  currency: string;
  /** What the salon asks of its clients, if it has said. */
  policies?: SalonPolicies;
  businessAddress?: string;
  businessPhone?: string;
  businessEmail?: string;
  /**
   * The confirmation number the client was shown when they booked. Only a
   * confirmation shows it: later emails have the record's id here instead.
   */
  appointmentId: string;
  notes?: string;
  /** Where the client changes it themselves, while they still can (#84). */
  manage?: ManageVisit;
  /** Where they turn reminders off, with no sign-in (#282). */
  choices?: string;
}

export interface AppointmentWords {
  subject: string;
  /** The line an inbox shows beside the subject. */
  preview: string;
  heading: string;
  subtitle: string;
  details: Detail[];
  policies: { title: string; text: string }[];
  action?: { label: string; link: string };
  /** How to change the appointment, or to book again. */
  next: string;
  /** In an email they can turn off, where to do it. */
  choices?: { label: string; link: string };
  footer: string;
}

/** "call 204-555-0100 or email hello@…", with what the salon has given. */
function reachSalon(salon: {
  businessName: string;
  businessPhone?: string;
  businessEmail?: string;
}): string {
  const ways = [
    salon.businessPhone && `call ${salon.businessPhone}`,
    salon.businessEmail && `email ${salon.businessEmail}`,
  ].filter(Boolean);
  return ways.join(' or ') || `contact ${salon.businessName}`;
}

/**
 * Every word of a client's email about their appointment, for both its HTML
 * and its plain text. It says what was booked and what the salon itself asks,
 * and nothing the salon never decided (#249).
 */
export function appointmentWords(
  data: AppointmentEmailData,
  notice: AppointmentNotice
): AppointmentWords {
  const { businessName, appointmentDate, appointmentTime } = data;
  const when = `${appointmentDate}, ${appointmentTime}`;
  const was = notice.kind === 'moved' ? notice.previous : undefined;
  // Someone else at the same time isn't a move.
  const sameTime =
    was?.appointmentDate === appointmentDate &&
    was.appointmentTime === appointmentTime;
  const opening = {
    confirmed: {
      subject: `You're booked at ${businessName}`,
      heading: "You're booked",
      subtitle: `Here's your appointment at ${businessName}.`,
    },
    moved: sameTime
      ? {
          subject: `Your appointment at ${businessName} is with ${data.staffName}`,
          heading: `You're with ${data.staffName}`,
          subtitle: `Your appointment at ${businessName} is still at the same time.`,
        }
      : {
          subject: `Your appointment at ${businessName} has moved`,
          heading: 'Your appointment has moved',
          subtitle: `${businessName} has you down for a new time.`,
        },
    cancelled: {
      subject: `Your appointment at ${businessName} is cancelled`,
      heading: 'Your appointment is cancelled',
      subtitle: `It was at ${businessName} on ${appointmentDate}.`,
    },
    restored: {
      subject: `Your appointment at ${businessName} is back on`,
      heading: 'Your appointment is back on',
      subtitle: `${businessName} told you it was cancelled. It's going ahead after all.`,
    },
    reminder: {
      subject: `Reminder: ${businessName}, ${appointmentDate}`,
      heading: 'See you soon',
      subtitle: `Your appointment at ${businessName} is coming up.`,
    },
  }[notice.kind];
  const cancelled = notice.kind === 'cancelled';
  const manage = cancelled ? undefined : data.manage;

  return {
    ...opening,
    preview: `${data.serviceName} with ${data.staffName}, ${when}`,
    details: [
      ...(notice.kind === 'confirmed'
        ? [{ label: 'Confirmation', value: data.appointmentId }]
        : []),
      { label: 'Service', value: data.serviceName },
      ...(was?.staffName
        ? [{ label: 'Was with', value: was.staffName, struck: true }]
        : []),
      { label: 'With', value: data.staffName },
      ...(was && !sameTime
        ? [
            {
              label: 'Was',
              value: `${was.appointmentDate}, ${was.appointmentTime}`,
              struck: true,
            },
          ]
        : []),
      { label: 'Date', value: appointmentDate },
      { label: 'Time', value: appointmentTime },
      { label: 'Length', value: formatDuration(data.duration) },
      { label: 'Price', value: formatMoney(data.price, data.currency) },
      ...(data.notes ? [{ label: 'Notes', value: data.notes }] : []),
    ],
    policies: cancelled ? [] : writtenPolicies(data.policies),
    action: manage && { label: 'Change or cancel', link: manage.link },
    next: manage
      ? `You can do that online until ${manage.until}. After that, ${reachSalon(data)}.`
      : `${cancelled ? 'To book again' : 'To change or cancel'}, ${reachSalon(data)}.`,
    choices:
      notice.kind === 'reminder' && data.choices
        ? { label: 'Stop these reminders', link: data.choices }
        : undefined,
    footer: `Sent by Lumina for ${businessName}. Replies to this address aren't read.`,
  };
}

/** The same email for a reader without HTML. */
export function appointmentText(
  data: AppointmentEmailData,
  notice: AppointmentNotice
): string {
  const words = appointmentWords(data, notice);
  return [
    `${words.heading}\n${words.subtitle}`,
    detailsText(words.details),
    [data.businessName, data.businessAddress].filter(Boolean).join('\n'),
    ...words.policies.map(({ title, text }) => `${title}\n${text}`),
    ...(words.action ? [`${words.action.label}:\n${words.action.link}`] : []),
    words.next,
    words.footer,
    ...(words.choices
      ? [`${words.choices.label}:\n${words.choices.link}`]
      : []),
  ].join('\n\n');
}
