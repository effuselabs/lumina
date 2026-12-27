import { randomUUID } from 'crypto';
import { render } from '@react-email/render';
import { createEmailProvider } from './provider';
import {
  type AppointmentEmailData,
  type AppointmentNotice,
  type PreviousVisit,
  appointmentText,
  appointmentWords,
} from './templates/appointment-words';
import BookingConfirmationEmail from './templates/booking-confirmation-email';
import type { SalonRecipient } from './salon-recipients';
import SalonAlertEmail, {
  type SalonAlertData,
  type SalonNews,
  salonAlertText,
  salonAlertWords,
} from './templates/salon-alert-email';
import type { EmailMessage, EmailProvider, EmailTemplateType } from './types';

/**
 * Every email about a visit: to its client when it is booked, moved, cancelled
 * or coming up, and to the salon when a client did it. One delivery path,
 * `createEmailProvider`.
 *
 * nodemailer was dropped entirely: it carried a HIGH advisory whose fix
 * (9.0.3) falls outside next-auth's optional peer range (^7 || ^8), so the
 * dependency could neither be kept nor upgraded — and the project had already
 * standardised on Resend.
 *
 * The public shape of `emailService` is unchanged so callers did not need
 * touching. `previewUrl` is retained in the return type and is always
 * undefined: it existed only for nodemailer's Ethereal test inbox.
 */

const TEMPLATE: Record<AppointmentNotice['kind'], EmailTemplateType> = {
  confirmed: 'booking_confirmation',
  moved: 'modification_notification',
  cancelled: 'cancellation_notification',
  restored: 'modification_notification',
  reminder: 'appointment_reminder',
};

const SALON_TEMPLATE: Record<SalonNews, EmailTemplateType> = {
  booked: 'staff_booking_alert',
  moved: 'staff_move_alert',
  cancelled: 'staff_cancellation_alert',
};

export interface BookingEmailData extends AppointmentEmailData {
  customerName: string;
  customerEmail: string;
  /** Optional, for provider-side attribution. */
  businessId?: string;
}

/** Something a client did, as their salon is told about it. */
interface SalonAlert extends SalonAlertData {
  businessId: string;
  appointmentId: string;
  /** For a new booking: what its client was given to quote. */
  confirmationNumber?: string;
}

interface SendBookingConfirmationResult {
  success: boolean;
  messageId?: string;
  /** Always undefined. Kept so existing callers still type-check. */
  previewUrl?: string;
  error?: string;
}

class EmailService {
  private lazyProvider?: EmailProvider;

  /**
   * Resolved on first send. ResendEmailProvider reads RESEND_API_KEY, and
   * this module is imported by API routes — constructing it at module scope
   * would break `next build` anywhere email secrets are absent, including
   * CI. The previous implementation built its transport in the constructor
   * of a module-scope singleton, which is exactly that failure.
   */
  private get provider(): EmailProvider {
    if (!this.lazyProvider) {
      this.lazyProvider = createEmailProvider();
    }
    return this.lazyProvider;
  }

  sendBookingConfirmation(
    data: BookingEmailData
  ): Promise<SendBookingConfirmationResult> {
    return this.send(data, { kind: 'confirmed' });
  }

  /**
   * Tell the salon a client booked, moved or cancelled: the stylist and every
   * owner, one email each. Each recipient is attempted even if an earlier one
   * fails, and the results come back in recipient order.
   */
  async sendSalonAlert(
    recipients: SalonRecipient[],
    data: SalonAlert,
    news: SalonNews
  ): Promise<SendBookingConfirmationResult[]> {
    const templateType = SALON_TEMPLATE[news];
    const results: SendBookingConfirmationResult[] = [];
    try {
      const { subject } = salonAlertWords(data, news);
      const html = await render(SalonAlertEmail({ data, news }));
      const text = salonAlertText(data, news);
      for (const { email } of recipients) {
        const now = new Date();
        const result = await this.provider.send({
          id: randomUUID(),
          businessId: data.businessId,
          to: email,
          from: process.env.EMAIL_FROM || 'noreply@mail.uselumina.app',
          subject,
          html,
          text,
          templateType,
          metadata: {
            appointmentId: data.appointmentId,
            ...(data.confirmationNumber && {
              confirmationNumber: data.confirmationNumber,
            }),
          },
          priority: 'normal',
          attemptCount: 0,
          maxAttempts: 3,
          scheduledAt: now,
          createdAt: now,
        });
        results.push(
          result.success
            ? { success: true, messageId: result.messageId }
            : {
                success: false,
                error: result.error ?? 'Email provider reported failure',
              }
        );
      }
    } catch (error) {
      console.error(`Failed to send ${templateType} email:`, error);
      results.push({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    return results;
  }

  /** The appointment moved. `previous` is where it was, in salon time. */
  sendAppointmentMoved(
    data: BookingEmailData,
    previous: PreviousVisit
  ): Promise<SendBookingConfirmationResult> {
    return this.send(data, { kind: 'moved', previous });
  }

  sendAppointmentCancelled(
    data: BookingEmailData
  ): Promise<SendBookingConfirmationResult> {
    return this.send(data, { kind: 'cancelled' });
  }

  /** Cancelled, said to be cancelled, and on after all. */
  sendAppointmentRestored(
    data: BookingEmailData
  ): Promise<SendBookingConfirmationResult> {
    return this.send(data, { kind: 'restored' });
  }

  /**
   * `unsubscribe` answers a mail app's own Unsubscribe button (RFC 8058): one
   * POST, with no page to open.
   */
  sendReminder(
    data: BookingEmailData,
    unsubscribe?: string
  ): Promise<SendBookingConfirmationResult> {
    return this.send(
      data,
      { kind: 'reminder' },
      unsubscribe && {
        'List-Unsubscribe': `<${unsubscribe}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      }
    );
  }

  private async send(
    data: BookingEmailData,
    notice: AppointmentNotice,
    headers?: Record<string, string> | ''
  ): Promise<SendBookingConfirmationResult> {
    try {
      const html = await render(BookingConfirmationEmail({ ...data, notice }));
      const text = appointmentText(data, notice);

      const message: EmailMessage = {
        id: randomUUID(),
        businessId: data.businessId ?? '',
        to: data.customerEmail,
        from: process.env.EMAIL_FROM || 'noreply@mail.uselumina.app',
        subject: appointmentWords(data, notice).subject,
        html,
        text,
        templateType: TEMPLATE[notice.kind],
        metadata: {
          appointmentId: data.appointmentId,
          businessName: data.businessName,
        },
        priority: 'high',
        attemptCount: 0,
        maxAttempts: 3,
        scheduledAt: new Date(),
        createdAt: new Date(),
        headers: headers || undefined,
      };

      const result = await this.provider.send(message);

      if (!result.success) {
        return {
          success: false,
          error: result.error ?? 'Email provider reported failure',
        };
      }

      return { success: true, messageId: result.messageId };
    } catch (error) {
      console.error(`Failed to send ${TEMPLATE[notice.kind]} email:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async verifyConnection(): Promise<boolean> {
    try {
      return await this.provider.healthCheck();
    } catch (error) {
      console.error('Email service verification failed:', error);
      return false;
    }
  }
}

// Export a singleton instance. Constructing it is now free — the provider,
// and therefore the API key, is resolved on first send.
export const emailService = new EmailService();
