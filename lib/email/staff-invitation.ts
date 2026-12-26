import { randomUUID } from 'crypto';
import { render } from '@react-email/render';
import { canSendEmail, createEmailProvider } from './provider';
import StaffInvitationEmail, {
  type StaffInvitationEmailProps,
  staffInvitationSubject,
  staffInvitationText,
} from './templates/staff-invitation-email';

/**
 * What became of an invitation's email. Never thrown: whoever invited
 * someone has to be told which of these happened, because in the last two
 * the link is theirs to pass on.
 */
export type InvitationDelivery = 'emailed' | 'not_set_up' | 'failed';

/**
 * Email a stylist their invitation (#247).
 *
 * The link opens the salon to whoever holds it, so nothing here logs the
 * message or its link, and it stays out of `metadata` too.
 */
export async function sendStaffInvitation(
  to: string,
  businessId: string,
  invitation: StaffInvitationEmailProps
): Promise<InvitationDelivery> {
  try {
    if (!canSendEmail()) return 'not_set_up';

    const now = new Date();
    const result = await createEmailProvider().send({
      id: randomUUID(),
      businessId,
      to,
      from: process.env.EMAIL_FROM || 'noreply@mail.uselumina.app',
      subject: staffInvitationSubject(invitation.salonName),
      html: await render(StaffInvitationEmail(invitation)),
      text: staffInvitationText(invitation),
      templateType: 'staff_invitation',
      metadata: {},
      priority: 'high',
      attemptCount: 0,
      maxAttempts: 1,
      scheduledAt: now,
      createdAt: now,
    });
    return result.success ? 'emailed' : 'failed';
  } catch (error) {
    // The name alone: a rendering error can quote what it was rendering.
    // eslint-disable-next-line no-console
    console.error(
      '[invitations] The email could not be sent:',
      error instanceof Error ? error.name : 'unknown error'
    );
    return 'failed';
  }
}
