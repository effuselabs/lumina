import { Heading, Link, Section, Text } from '@react-email/components';
import { brand, email } from '@/lib/design/tokens';
import {
  type AppointmentEmailData,
  type AppointmentNotice,
  appointmentWords,
} from './appointment-words';
import {
  EmailButton,
  EmailDetails,
  EmailFrame,
  footer,
  footerLink,
  footerText,
  section,
} from './frame';

/** The client's email about one appointment. Its words: appointment-words.ts. */
export default function BookingConfirmationEmail({
  notice = { kind: 'confirmed' },
  ...data
}: AppointmentEmailData & { notice?: AppointmentNotice }) {
  const words = appointmentWords(data, notice);
  const { businessName, businessAddress, businessPhone, businessEmail } = data;

  return (
    <EmailFrame {...words}>
      <EmailDetails details={words.details} />

      <Section style={section}>
        <Heading as="h2" style={h2}>
          {businessName}
        </Heading>
        {businessAddress && (
          <Text style={businessDetail}>{businessAddress}</Text>
        )}
        {businessPhone && (
          <Text style={businessDetail}>
            <Link href={`tel:${businessPhone}`}>{businessPhone}</Link>
          </Text>
        )}
        {businessEmail && (
          <Text style={businessDetail}>
            <Link href={`mailto:${businessEmail}`}>{businessEmail}</Link>
          </Text>
        )}
      </Section>

      {words.policies.length > 0 && (
        <Section style={section}>
          <Heading as="h2" style={h2}>
            Good to know
          </Heading>
          {words.policies.map(({ title, text }) => (
            <Section key={title}>
              <Text style={policyTitle}>{title}</Text>
              <Text style={policyText}>{text}</Text>
            </Section>
          ))}
        </Section>
      )}

      <Section style={footer}>
        {words.action && (
          <EmailButton href={words.action.link}>
            {words.action.label}
          </EmailButton>
        )}
        <Text style={nextText}>{words.next}</Text>
        <Text style={footerText}>{words.footer}</Text>
        {words.choices && (
          <Text style={footerText}>
            <Link href={words.choices.link} style={footerLink}>
              {words.choices.label}
            </Link>
          </Text>
        )}
      </Section>
    </EmailFrame>
  );
}

const h2 = {
  color: brand.deepTeal,
  fontSize: '20px',
  fontWeight: 'bold',
  margin: '0 0 16px',
};

const businessDetail = {
  color: email.textMuted,
  fontSize: '14px',
  margin: '0 0 4px',
};

const policyTitle = {
  color: email.text,
  fontSize: '14px',
  fontWeight: '600',
  margin: '0 0 4px',
};

const policyText = {
  color: email.text,
  fontSize: '14px',
  margin: '0 0 12px',
  // An owner's line breaks are part of what they wrote.
  whiteSpace: 'pre-line' as const,
};

const nextText = {
  color: email.text,
  fontSize: '14px',
  margin: '0 0 12px',
};
