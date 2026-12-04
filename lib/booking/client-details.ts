/**
 * The client's details on the booking page: what is checked before the
 * booking is sent, and the copy a client may keep on their own device.
 *
 * The server validates the booking with Zod (`book/route.ts`); this only
 * saves a client the round trip and says which field to fix. It used to
 * allow names of ASCII letters only, which turned away José and Zoë, and
 * phone numbers of digits only, which turned away "(204) 555-0123".
 */

export interface ClientDetails {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}

export type DetailsErrors = Partial<Record<keyof ClientDetails, string>>;

export function checkDetails(details: ClientDetails): DetailsErrors {
  const errors: DetailsErrors = {};
  if (!details.firstName.trim()) errors.firstName = 'Enter your first name.';
  if (!details.lastName.trim()) errors.lastName = 'Enter your last name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) {
    errors.email = 'Enter an email address like name@example.com.';
  }
  const digits = details.phone.replace(/\D/g, '');
  if (digits.length < 10 || details.phone.trim().length > 20) {
    errors.phone = 'Enter a phone number with its area code.';
  }
  return errors;
}

/**
 * Details a client asked this device to remember (P5: returning clients are
 * remembered on their own device, only if they opt in, and never looked up).
 * One salon's page never reads another's copy.
 */
const key = (businessId: string) => `lumina-book:${businessId}`;

export function rememberedDetails(businessId: string): ClientDetails | null {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(key(businessId)) ?? 'null'
    );
    if (
      stored &&
      typeof stored === 'object' &&
      ['firstName', 'lastName', 'email', 'phone'].every(
        field => typeof (stored as Record<string, unknown>)[field] === 'string'
      )
    ) {
      const { firstName, lastName, email, phone } = stored as ClientDetails;
      return { firstName, lastName, email, phone };
    }
  } catch {
    // Storage blocked (private mode) or a corrupt entry: nothing remembered.
  }
  return null;
}

export function rememberDetails(businessId: string, details: ClientDetails) {
  try {
    const { firstName, lastName, email, phone } = details;
    window.localStorage.setItem(
      key(businessId),
      JSON.stringify({ firstName, lastName, email, phone })
    );
  } catch {
    // Not remembered; the booking itself is unaffected.
  }
}

export function forgetDetails(businessId: string) {
  try {
    window.localStorage.removeItem(key(businessId));
  } catch {
    // Nothing to forget.
  }
}
