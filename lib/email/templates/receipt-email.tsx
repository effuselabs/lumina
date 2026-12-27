import { Column, Link, Row, Section, Text } from '@react-email/components';
import { email } from '@/lib/design/tokens';
import { formatCents } from '@/lib/sales/settle';
import { EmailFrame, footer, footerText, section } from './frame';

/** An amount in cents; what was given back is negative. */
interface ReceiptRow {
  label: string;
  amount: number;
}

export interface ReceiptData {
  number: number;
  businessName: string;
  businessAddress?: string;
  businessPhone?: string;
  businessEmail?: string;
  /** "Tuesday, December 29, 2026", on the salon's calendar. */
  date: string;
  currency: string;
  lines: ReceiptRow[];
  taxes: ReceiptRow[];
  total: number;
  /** How it was paid: a cash total's rounding, payments, tips, refunds. */
  paid: ReceiptRow[];
  /** "GST 12345 6789 RT0001", as the owner typed them. */
  registrations: string[];
}

const signed = (cents: number, currency: string) =>
  cents < 0
    ? `−${formatCents(-cents, currency)}`
    : formatCents(cents, currency);

/** The words, shared by the HTML and the plain text. */
export function receiptWords(receipt: ReceiptData) {
  const { businessName, businessPhone, businessEmail, currency } = receipt;
  const ways = [
    businessPhone && `call ${businessPhone}`,
    businessEmail && `email ${businessEmail}`,
  ].filter(Boolean);
  return {
    subject: `Your receipt from ${businessName}`,
    heading: 'Your receipt',
    subtitle: `${businessName}, ${receipt.date}`,
    preview: `${formatCents(receipt.total, currency)} at ${businessName}`,
    total: `Total (${currency})`,
    small: [`Receipt ${receipt.number}`, ...receipt.registrations],
    footer: `Sent by Lumina for ${businessName}. Replies to this address aren't read. If something looks wrong, ${ways.join(' or ') || `contact ${businessName}`}.`,
  };
}

export function receiptText(receipt: ReceiptData): string {
  const words = receiptWords(receipt);
  const rows = (list: ReceiptRow[]) =>
    list
      .map(row => `${row.label}: ${signed(row.amount, receipt.currency)}`)
      .join('\n');
  return [
    `${words.heading}\n${words.subtitle}`,
    rows([
      ...receipt.lines,
      ...receipt.taxes,
      { label: words.total, amount: receipt.total },
    ]),
    rows(receipt.paid),
    [receipt.businessName, receipt.businessAddress, ...words.small]
      .filter(Boolean)
      .join('\n'),
    words.footer,
  ].join('\n\n');
}

export default function ReceiptEmail(receipt: ReceiptData) {
  const words = receiptWords(receipt);
  const row = ({ label, amount }: ReceiptRow, index: number) => (
    <Money key={index} label={label}>
      {signed(amount, receipt.currency)}
    </Money>
  );
  return (
    <EmailFrame {...words}>
      <Section style={section}>
        {receipt.lines.map(row)}
        {receipt.taxes.map(row)}
        <Money label={words.total} strong>
          {signed(receipt.total, receipt.currency)}
        </Money>
      </Section>
      <Section style={section}>{receipt.paid.map(row)}</Section>
      <Section style={section}>
        <Text style={strongText}>{receipt.businessName}</Text>
        {receipt.businessAddress && (
          <Text style={small}>{receipt.businessAddress}</Text>
        )}
        {receipt.businessPhone && (
          <Text style={small}>
            <Link href={`tel:${receipt.businessPhone}`}>
              {receipt.businessPhone}
            </Link>
          </Text>
        )}
        {words.small.map(line => (
          <Text key={line} style={small}>
            {line}
          </Text>
        ))}
      </Section>
      <Section style={footer}>
        <Text style={footerText}>{words.footer}</Text>
      </Section>
    </EmailFrame>
  );
}

function Money({
  label,
  strong,
  children,
}: {
  label: string;
  strong?: boolean;
  children: string;
}) {
  const style = strong ? strongText : plainText;
  return (
    <Row>
      <Column style={{ verticalAlign: 'top' }}>
        <Text style={style}>{label}</Text>
      </Column>
      <Column align="right" style={amountColumn}>
        <Text style={style}>{children}</Text>
      </Column>
    </Row>
  );
}

const plainText = {
  color: email.text,
  fontSize: '14px',
  lineHeight: '1.5',
  margin: '0 0 6px',
};

const strongText = {
  ...plainText,
  fontSize: '16px',
  fontWeight: '600',
};

const small = {
  ...plainText,
  color: email.textMuted,
  margin: '0 0 4px',
};

const amountColumn = {
  paddingLeft: '16px',
  verticalAlign: 'top' as const,
  whiteSpace: 'nowrap' as const,
};
