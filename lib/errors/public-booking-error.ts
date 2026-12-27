import { PublicBookingErrorType } from '@/types/booking';

export class PublicBookingError extends Error {
  public readonly type: PublicBookingErrorType;
  public readonly userMessage: string;

  constructor(
    type: PublicBookingErrorType,
    message: string,
    userMessage: string
  ) {
    super(message);
    this.name = 'PublicBookingError';
    this.type = type;
    this.userMessage = userMessage;
  }

  toJSON() {
    return {
      type: this.type,
      message: this.message,
      userMessage: this.userMessage,
    };
  }
}
