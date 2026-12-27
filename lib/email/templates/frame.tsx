import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';
import { base, brand, email } from '@/lib/design/tokens';
import type { ReactNode } from 'react';

/** The parts every email about a visit is made of, for the client and the salon. */

/** One line of what was booked. `struck` for what it no longer is. */
export interface Detail {
  label: string;
  value: string;
  struck?: boolean;
}

export function EmailFrame({
  preview,
  heading,
  subtitle,
  children,
}: {
  /** The line an inbox shows beside the subject. */
  preview: string;
  heading: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={header}>
            <Heading style={h1}>{heading}</Heading>
            <Text style={subtitleStyle}>{subtitle}</Text>
          </Section>
          {children}
        </Container>
      </Body>
    </Html>
  );
}

export function EmailDetails({ details }: { details: Detail[] }) {
  return (
    <Section style={section}>
      {details.map(({ label, value, struck }) => (
        <Row key={label} style={detailRow}>
          <Column style={labelColumn}>
            <Text style={labelStyle}>{label}</Text>
          </Column>
          <Column style={valueColumn}>
            <Text style={struck ? previousValue : valueStyle}>{value}</Text>
          </Column>
        </Row>
      ))}
    </Section>
  );
}

export function EmailButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Button href={href} style={button}>
      {children}
    </Button>
  );
}

/** The same details for a reader without HTML. */
export const detailsText = (details: Detail[]) =>
  details.map(({ label, value }) => `${label}: ${value}`).join('\n');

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

const subtitleStyle = {
  color: brand.deepTeal,
  fontSize: '16px',
  margin: '0',
};

/** A part of the email, ruled off from the next. */
export const section = {
  padding: '24px',
  borderBottom: `1px solid ${email.divider}`,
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

const button = {
  backgroundColor: brand.deepTeal,
  borderRadius: '8px',
  color: base.white,
  display: 'inline-block',
  fontSize: '16px',
  fontWeight: '600',
  margin: '0 0 16px',
  padding: '14px 24px',
  textDecoration: 'none',
};

export const footer = {
  padding: '24px',
  textAlign: 'center' as const,
};

export const footerText = {
  color: email.textMuted,
  fontSize: '12px',
  margin: '0 0 8px',
};

export const footerLink = {
  color: email.textMuted,
  textDecoration: 'underline',
};
