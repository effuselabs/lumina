import { formatDuration, formatMoney } from '@/lib/booking/booking-format';
import {
  type SalonPolicies,
  writtenPolicies,
} from '@/lib/booking/salon-policies';

/**
 * Why the client is hearing from us. A confirmation by default; a move carries
 * where the appointment was, so the client can see what changed.
 */
export type AppointmentNotice =
  | { kind: 'confirmed' }
  | {
      kind: 'moved';
      previous: { appointmentDate: string; appointmentTime: string };
    }
  | { kind: 'cancelled' };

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
}

export interface AppointmentWords {
  subject: string;
  /** The line an inbox shows beside the subject. */
  preview: string;
  heading: string;
  subtitle: string;
  details: { label: string; value: string; struck?: boolean }[];
  policies: { title: string; text: string }[];
  /** How to change the appointment, or to book again. */
  next: string;
  footer: string;
}

/** "call 204-555-0100 or email hello@…", with what the salon has given. */
export function reachSalon(salon: {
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
  const opening = {
    confirmed: {
      subject: `You're booked at ${businessName}`,
      heading: "You're booked",
      subtitle: `Here's your appointment at ${businessName}.`,
    },
    moved: {
      subject: `Your appointment at ${businessName} has moved`,
      heading: 'Your appointment has moved',
      subtitle: `${businessName} has you down for a new time.`,
    },
    cancelled: {
      subject: `Your appointment at ${businessName} is cancelled`,
      heading: 'Your appointment is cancelled',
      subtitle: `It was at ${businessName} on ${appointmentDate}.`,
    },
  }[notice.kind];
  const cancelled = notice.kind === 'cancelled';

  return {
    ...opening,
    preview: `${data.serviceName} with ${data.staffName}, ${when}`,
    details: [
      ...(notice.kind === 'confirmed'
        ? [{ label: 'Confirmation', value: data.appointmentId }]
        : []),
      { label: 'Service', value: data.serviceName },
      { label: 'With', value: data.staffName },
      ...(notice.kind === 'moved'
        ? [
            {
              label: 'Was',
              value: `${notice.previous.appointmentDate}, ${notice.previous.appointmentTime}`,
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
    next: `${cancelled ? 'To book again' : 'To change or cancel'}, ${reachSalon(data)}.`,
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
    words.details.map(({ label, value }) => `${label}: ${value}`).join('\n'),
    [data.businessName, data.businessAddress].filter(Boolean).join('\n'),
    ...words.policies.map(({ title, text }) => `${title}\n${text}`),
    words.next,
    words.footer,
  ].join('\n\n');
}
