import { consentChange } from '@/lib/clients/consent';
import { prisma } from '@/lib/prisma';
import { Client, Prisma } from '@prisma/client';

export interface BookingClientData {
  businessId: string;
  firstName: string;
  lastName: string;
  /** Both are given online; the desk may have only one. */
  email?: string;
  phone?: string;
  notes?: string;
  health: string | null;
  marketingOptIn: boolean;
}

export class ClientService {
  /**
   * The client a public booking belongs to: an existing one matched by email,
   * then by phone, or a new one made from what was typed.
   *
   * An existing client's record is never changed. The person booking is a
   * stranger to the server — anyone can type anyone's email or phone number —
   * so a booking used to be able to overwrite a client's saved name, marketing
   * consent and notes. What they typed is kept on the appointment instead
   * (`clientName`, `clientEmail`, `clientPhone`), for staff to reconcile.
   *
   * `Client` is unique on (businessId, email) and on (businessId, phone)
   * separately, so the two can match different people (a household sharing a
   * phone); the email match wins.
   */
  static async findOrCreateForBooking(
    data: BookingClientData
  ): Promise<{ client: Client; created: boolean }> {
    const email = data.email?.toLowerCase().trim() || null;
    const phone = data.phone ? this.normalizePhoneNumber(data.phone) : null;

    const [emailMatch, phoneMatch] = await Promise.all([
      email
        ? prisma.client.findUnique({
            where: { businessId_email: { businessId: data.businessId, email } },
          })
        : null,
      phone
        ? prisma.client.findUnique({
            where: { businessId_phone: { businessId: data.businessId, phone } },
          })
        : null,
    ]);

    const existing = emailMatch ?? phoneMatch;
    if (existing) return { client: existing, created: false };

    const client = await prisma.client.create({
      data: {
        businessId: data.businessId,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email,
        phone,
        // The box asks about email, so it is a yes to nothing else.
        ...consentChange(
          { emailMarketing: data.marketingOptIn },
          null,
          'ONLINE_BOOKING'
        ),
        notes: data.notes?.trim() || null,
        health: data.health,
      },
    });
    return { client, created: true };
  }

  /**
   * Normalize phone number for consistent storage and lookup
   */
  static normalizePhoneNumber(phone: string): string {
    // Remove all non-digit characters except +
    const cleaned = phone.replace(/[^\d+]/g, '');

    // If it starts with +1 and has 11 digits total, keep as is
    if (cleaned.startsWith('+1') && cleaned.length === 12) {
      return cleaned;
    }

    // If it starts with 1 and has 11 digits, add +
    if (cleaned.startsWith('1') && cleaned.length === 11) {
      return `+${cleaned}`;
    }

    // If it has 10 digits, assume US number and add +1
    if (cleaned.length === 10) {
      return `+1${cleaned}`;
    }

    // For international numbers starting with +, keep as is
    if (cleaned.startsWith('+')) {
      return cleaned;
    }

    // Default: return as is with + prefix if not present
    return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  }
}
