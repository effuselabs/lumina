import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';
import { base, brand, email } from '@/lib/design/tokens';
import {
  type AppointmentEmailData,
  type AppointmentNotice,
  appointmentWords,
} from './appointment-words';

/** The client's email about one appointment. Its words: appointment-words.ts. */
export default function BookingConfirmationEmail({
  notice = { kind: 'confirmed' },
  ...data
}: AppointmentEmailData & { notice?: AppointmentNotice }) {
  const words = appointmentWords(data, notice);
  const { businessName, businessAddress, businessPhone, businessEmail } = data;

  return (
    <Html lang="en">
      <Head />
      <Preview>{words.preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Heading style={h1}>{words.heading}</Heading>
            <Text style={subtitle}>{words.subtitle}</Text>
          </Section>

          <Section style={appointmentSection}>
            {words.details.map(({ label, value, struck }) => (
              <Row key={label} style={detailRow}>
                <Column style={labelColumn}>
                  <Text style={labelStyle}>{label}</Text>
                </Column>
                <Column style={valueColumn}>
                  <Text style={struck ? previousValue : valueStyle}>
                    {value}
                  </Text>
                </Column>
              </Row>
            ))}
          </Section>

          <Section style={businessSection}>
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
            <Section style={policiesSection}>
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
            <Text style={nextText}>{words.next}</Text>
            <Text style={footerText}>{words.footer}</Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

// Styles
const main = {
  backgroundColor: email.canvas,
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

const container = {
  backgroundColor: base.white,
  margin: '0 auto',
  padding: '20px 0 48px',
  marginBottom: '64px',
  maxWidth: '600px',
};

const header = {
  padding: '32px 24px',
  textAlign: 'center' as const,
  backgroundColor: brand.gold,
};

const h1 = {
  color: brand.deepTeal,
  fontSize: '28px',
  fontWeight: 'bold',
  margin: '0 0 8px',
};

const subtitle = {
  color: brand.deepTeal,
  fontSize: '16px',
  margin: '0',
};

const appointmentSection = {
  padding: '24px',
  borderBottom: `1px solid ${email.divider}`,
};

const businessSection = {
  padding: '24px',
  borderBottom: `1px solid ${email.divider}`,
};

const policiesSection = {
  padding: '24px',
  borderBottom: `1px solid ${email.divider}`,
};

const footer = {
  padding: '24px',
  textAlign: 'center' as const,
};

const h2 = {
  color: brand.deepTeal,
  fontSize: '20px',
  fontWeight: 'bold',
  margin: '0 0 16px',
};

const detailRow = {
  marginBottom: '12px',
};

const labelColumn = {
  width: '40%',
  verticalAlign: 'top' as const,
};

const valueColumn = {
  width: '60%',
  verticalAlign: 'top' as const,
};

const labelStyle = {
  color: email.textMuted,
  fontSize: '14px',
  fontWeight: '500',
  margin: '0',
};

const valueStyle = {
  color: email.text,
  fontSize: '14px',
  fontWeight: '600',
  margin: '0',
};

const previousValue = {
  ...valueStyle,
  color: email.textMuted,
  fontWeight: '500',
  textDecoration: 'line-through',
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

const footerText = {
  color: email.textMuted,
  fontSize: '12px',
  margin: '0 0 8px',
};
