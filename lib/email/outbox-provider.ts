import { BaseEmailProvider } from './base-email-provider';
import { outboxDir, toOutboxEmail, writeToOutbox } from './outbox';
import type {
  DeliveryStatus,
  EmailMessage,
  ProviderLimits,
  SendResult,
} from './types';

/**
 * Delivers every email to a directory on disk instead of sending it.
 *
 * Selected by `EMAIL_TRANSPORT=outbox` (see `./provider.ts`). Extends the base
 * provider, so a message the Resend provider would reject for a bad address or
 * a missing subject is rejected here too — a test that passes against the
 * outbox has exercised the same validation as production.
 */
export class OutboxEmailProvider extends BaseEmailProvider {
  private readonly dir: string;
  private readonly now: () => Date;

  constructor(options: { dir?: string; now?: () => Date } = {}) {
    super('Outbox');
    this.dir = options.dir ?? outboxDir();
    this.now = options.now ?? (() => new Date());
  }

  protected async sendEmail(email: EmailMessage): Promise<SendResult> {
    const sentAt = this.now();
    await writeToOutbox(this.dir, toOutboxEmail(email, sentAt));
    return { success: true, messageId: email.id };
  }

  async getDeliveryStatus(messageId: string): Promise<DeliveryStatus> {
    return {
      messageId,
      status: 'delivered',
      timestamp: this.now(),
    };
  }

  async trackDelivery(): Promise<void> {
    // Nothing to track: writing the file is delivery.
  }

  getProviderLimits(): ProviderLimits {
    return {
      maxRecipientsPerMessage: 1,
      maxMessagesPerSecond: Number.POSITIVE_INFINITY,
      maxMessagesPerDay: Number.POSITIVE_INFINITY,
      // Matches Resend's, so an email too big to send fails here too.
      maxMessageSize: 10 * 1024 * 1024,
    };
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }
}
