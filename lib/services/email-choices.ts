import { consentChange } from '@/lib/clients/consent';
import { prisma } from '@/lib/prisma';

/**
 * What a client gets by email from one salon, as they choose it themselves
 * from a link (#282). Emails about a visit they book, move or cancel aren't
 * among them: those say what they just did.
 */
export interface EmailChoices {
  /** The day before a visit. */
  reminders: boolean;
  /** News and offers. */
  offers: boolean;
}

const ON_FILE = {
  businessId: true,
  email: true,
  emailReminders: true,
  emailMarketing: true,
  smsMarketing: true,
} as const;

/** Null when the client is gone, or their salon has closed its account. */
export async function emailChoices(clientId: string) {
  const client = await prisma.client.findFirst({
    where: { id: clientId, business: { isActive: true } },
    select: ON_FILE,
  });
  return (
    client && {
      businessId: client.businessId,
      email: client.email,
      reminders: client.emailReminders,
      offers: client.emailMarketing,
    }
  );
}

export async function changeEmailChoices(
  clientId: string,
  { reminders, offers }: Partial<EmailChoices>
): Promise<EmailChoices | null> {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: ON_FILE,
  });
  if (!client) return null;
  const saved = await prisma.client.update({
    where: { id: clientId },
    data: {
      emailReminders: reminders,
      ...consentChange({ emailMarketing: offers }, client, 'EMAIL_LINK'),
    },
    select: { emailReminders: true, emailMarketing: true },
  });
  return { reminders: saved.emailReminders, offers: saved.emailMarketing };
}
