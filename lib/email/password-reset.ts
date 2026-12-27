import { randomUUID } from 'crypto';
import { render } from '@react-email/render';
import { createEmailProvider } from './provider';
import PasswordResetEmail, {
  PASSWORD_RESET_SUBJECT,
  type PasswordResetEmailProps,
  passwordResetText,
} from './templates/password-reset-email';

/**
 * Email someone a link to choose a new password (#166).
 *
 * The link opens the account to whoever holds it, so nothing here logs the
 * message or its link, and it stays out of `metadata` too.
 */
export async function sendPasswordReset(
  to: string,
  reset: PasswordResetEmailProps
): Promise<void> {
  const now = new Date();
  const result = await createEmailProvider().send({
    id: randomUUID(),
    // From Lumina and not from a salon: one account can work at several.
    businessId: '',
    to,
    from: process.env.EMAIL_FROM || 'noreply@mail.uselumina.app',
    subject: PASSWORD_RESET_SUBJECT,
    html: await render(PasswordResetEmail(reset)),
    text: passwordResetText(reset),
    templateType: 'password_reset',
    metadata: {},
    priority: 'high',
    attemptCount: 0,
    maxAttempts: 1,
    scheduledAt: now,
    createdAt: now,
  });
  if (!result.success) throw new Error('The reset email was refused');
}
