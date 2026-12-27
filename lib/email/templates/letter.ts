import { base, brand, email } from '@/lib/design/tokens';

/**
 * How an email from Lumina to someone who works at a salon is set: a letter
 * with one button. Emails to clients are framed by `frame.tsx`.
 */
export const main = {
  backgroundColor: email.canvas,
  fontFamily:
    '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Ubuntu,sans-serif',
};

export const container = {
  backgroundColor: base.white,
  margin: '0 auto',
  padding: '40px 32px',
  maxWidth: '560px',
};

export const h1 = {
  color: brand.deepTeal,
  fontSize: '26px',
  fontWeight: 'bold',
  lineHeight: '1.25',
  margin: '0 0 24px',
};

export const paragraph = {
  color: email.text,
  fontSize: '16px',
  lineHeight: '1.5',
  margin: '0 0 16px',
};

export const button = {
  backgroundColor: brand.deepTeal,
  borderRadius: '8px',
  color: base.white,
  display: 'inline-block',
  fontSize: '16px',
  fontWeight: '600',
  margin: '8px 0 24px',
  padding: '14px 24px',
  textDecoration: 'none',
};

export const small = {
  color: email.textMuted,
  fontSize: '14px',
  lineHeight: '1.5',
  margin: '0 0 12px',
};

export const plainLink = {
  color: email.textMuted,
  textDecoration: 'underline',
  wordBreak: 'break-all' as const,
};
