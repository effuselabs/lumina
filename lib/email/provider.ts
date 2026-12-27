import { OutboxEmailProvider } from './outbox-provider';
import { ResendEmailProvider } from './resend-provider';
import type { EmailProvider } from './types';

/**
 * The one place that decides where email goes.
 *
 * There used to be three copies of "construct a ResendEmailProvider from the
 * environment" — in email-service, notification-service and queue-worker — so
 * a test transport would have had to be wired three times, and the fourth
 * sender (password reset, #166) would have made a fourth copy.
 *
 * Call it lazily, on first send, never at module scope: the Resend provider
 * throws without RESEND_API_KEY, and `next build` imports these modules where
 * no secrets exist (CLAUDE.md, non-negotiable 4).
 */

/** Set to `outbox` to write email to disk instead of sending it. */
const EMAIL_TRANSPORT_ENV_VAR = 'EMAIL_TRANSPORT';

export type EmailTransport = 'resend' | 'outbox';

export function emailTransport(
  env: Record<string, string | undefined> = process.env
): EmailTransport {
  const requested = env[EMAIL_TRANSPORT_ENV_VAR];
  if (!requested || requested === 'resend') return 'resend';

  if (requested === 'outbox') {
    // A production server that writes its clients' emails to its own disk
    // has silently stopped emailing anyone. Refuse loudly instead.
    if (env.NODE_ENV === 'production') {
      throw new Error(
        `${EMAIL_TRANSPORT_ENV_VAR}=outbox is for tests and cannot be used ` +
          'in production: no email would be delivered.'
      );
    }
    return 'outbox';
  }

  // A typo must not quietly fall back to sending real email from a test run.
  throw new Error(
    `Unknown ${EMAIL_TRANSPORT_ENV_VAR} "${requested}". Use "resend" or "outbox".`
  );
}

/**
 * Whether an email could go out at all, so a screen can say "email isn't set
 * up here" rather than blame a delivery that was never attempted.
 */
export function canSendEmail(
  env: Record<string, string | undefined> = process.env
): boolean {
  return emailTransport(env) === 'outbox' || Boolean(env.RESEND_API_KEY);
}

export function createEmailProvider(
  config: { fromEmail?: string; fromName?: string } = {},
  env: Record<string, string | undefined> = process.env
): EmailProvider {
  if (emailTransport(env) === 'outbox') {
    return new OutboxEmailProvider();
  }

  return new ResendEmailProvider({
    apiKey: env.RESEND_API_KEY || '',
    fromEmail: config.fromEmail || env.EMAIL_FROM,
    fromName: config.fromName || env.EMAIL_FROM_NAME || 'Lumina',
  });
}
