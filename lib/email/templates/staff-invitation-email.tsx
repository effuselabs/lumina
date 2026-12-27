import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import { brand } from '@/lib/design/tokens';
import {
  button,
  container,
  h1,
  main,
  paragraph,
  plainLink,
  small,
} from './letter';

export interface StaffInvitationEmailProps {
  /** As the owner typed it, so it may be a first name or a chair's name. */
  stylistName: string;
  inviterName: string;
  salonName: string;
  /** Their own words to the stylist, if they wrote any. */
  message?: string;
  link: string;
  /** The last day the link works, in the salon's time: "January 2". */
  until: string;
}

export const staffInvitationSubject = (salonName: string) =>
  `Join ${salonName} on Lumina`;

/** An owner asking a stylist to join the salon (#247). */
export default function StaffInvitationEmail({
  stylistName,
  inviterName,
  salonName,
  message,
  link,
  until,
}: StaffInvitationEmailProps) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{`${inviterName} has invited you to ${salonName}`}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading style={h1}>Join {salonName}</Heading>
          <Text style={paragraph}>Hi {stylistName},</Text>
          <Text style={paragraph}>
            {inviterName} has invited you to join {salonName} on Lumina, where
            the salon keeps its calendar. You’ll see your own day there and who
            is booked with you.
          </Text>
          {message && (
            <Section style={quote}>
              <Text style={quoteText}>{message}</Text>
            </Section>
          )}
          <Button href={link} style={button}>
            Join {salonName}
          </Button>
          <Text style={small}>
            Or open this link:{' '}
            <Link href={link} style={plainLink}>
              {link}
            </Link>
          </Text>
          <Text style={small}>
            The link is yours alone, and works until {until}. If you don’t know{' '}
            {salonName}, ignore this email and nothing will happen.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/** The same email for a reader that shows no HTML. */
export function staffInvitationText({
  stylistName,
  inviterName,
  salonName,
  message,
  link,
  until,
}: StaffInvitationEmailProps): string {
  return [
    `Hi ${stylistName},`,
    `${inviterName} has invited you to join ${salonName} on Lumina, where the salon keeps its calendar. You’ll see your own day there and who is booked with you.`,
    message && `“${message}”`,
    `Join ${salonName}:\n${link}`,
    `The link is yours alone, and works until ${until}. If you don’t know ${salonName}, ignore this email and nothing will happen.`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

const quote = {
  borderLeft: `3px solid ${brand.gold}`,
  margin: '0 0 24px',
  paddingLeft: '16px',
};

const quoteText = {
  ...paragraph,
  margin: '0',
  whiteSpace: 'pre-line' as const,
};
