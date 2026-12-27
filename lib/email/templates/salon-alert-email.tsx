import { Section, Text } from '@react-email/components';
import { formatMoney } from '@/lib/booking/booking-format';
import {
  type Detail,
  EmailButton,
  EmailDetails,
  EmailFrame,
  detailsText,
  footer,
  footerText,
} from './frame';

/** What a client did, as their salon hears about it. */
export type SalonNews = 'booked' | 'moved' | 'cancelled';

/** The visit it is about. Times already in salon time. */
export interface SalonAlertData {
  businessName: string;
  clientName: string;
  /** A client booked at the desk may have given none. */
  clientEmail?: string;
  clientPhone?: string;
  serviceName: string;
  staffName: string;
  appointmentDate: string;
  appointmentTime: string;
  /** When it was, for one that moved. */
  previous?: { appointmentDate: string; appointmentTime: string };
  price: number;
  /** The salon's currency, an ISO 4217 code. */
  currency: string;
  notes?: string;
  /** Where the salon sees that day. */
  viewLink: string;
}

/** Every word of it, for the HTML and the plain text. */
export function salonAlertWords(data: SalonAlertData, news: SalonNews) {
  const { businessName, clientName } = data;
  const said = {
    booked: {
      subject: `New booking at ${businessName}`,
      heading: 'New booking',
      subtitle: `${clientName} is booked for ${data.serviceName}.`,
    },
    moved: {
      subject: `${clientName} moved their visit at ${businessName}`,
      heading: 'A visit has moved',
      subtitle: `${clientName} chose a new time online.`,
    },
    cancelled: {
      subject: `${clientName} cancelled at ${businessName}`,
      heading: 'A visit is cancelled',
      subtitle: `${clientName} cancelled online. The time is free again.`,
    },
  }[news];
  const details: Detail[] = [
    { label: 'Client', value: clientName },
    ...(data.clientPhone ? [{ label: 'Phone', value: data.clientPhone }] : []),
    ...(data.clientEmail ? [{ label: 'Email', value: data.clientEmail }] : []),
    { label: 'Service', value: `${data.serviceName} with ${data.staffName}` },
    ...(data.previous
      ? [
          {
            label: 'Was',
            value: `${data.previous.appointmentDate}, ${data.previous.appointmentTime}`,
            struck: true,
          },
        ]
      : []),
    { label: 'Date', value: data.appointmentDate },
    { label: 'Time', value: data.appointmentTime },
    { label: 'Price', value: formatMoney(data.price, data.currency) },
    ...(data.notes ? [{ label: 'Notes', value: data.notes }] : []),
  ];
  return {
    ...said,
    preview: `${data.appointmentDate}, ${data.appointmentTime}`,
    details,
    footer: `Sent by Lumina for ${businessName}. Replies to this address aren't read.`,
  };
}

/** The salon's email about something a client did with a visit. */
export default function SalonAlertEmail({
  data,
  news,
}: {
  data: SalonAlertData;
  news: SalonNews;
}) {
  const words = salonAlertWords(data, news);
  return (
    <EmailFrame {...words}>
      <EmailDetails details={words.details} />
      <Section style={footer}>
        <EmailButton href={data.viewLink}>Open the calendar</EmailButton>
        <Text style={footerText}>{words.footer}</Text>
      </Section>
    </EmailFrame>
  );
}

/** The same email for a reader without HTML. */
export function salonAlertText(data: SalonAlertData, news: SalonNews): string {
  const words = salonAlertWords(data, news);
  return [
    `${words.heading}\n${words.subtitle}`,
    detailsText(words.details),
    `Open the calendar:\n${data.viewLink}`,
    words.footer,
  ].join('\n\n');
}
