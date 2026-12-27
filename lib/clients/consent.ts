import type { ConsentSource } from '@prisma/client';

/**
 * Agreeing to offers and news (#281). Canadian law (CASL) wants consent before
 * the first message, and a salon has to be able to show it: when it was given
 * and where. So a yes is stored with both, a yes already on file keeps its own,
 * and a no clears them.
 */

/** Where a yes was given, after "said yes to email". */
export const CONSENT_WORDS: Record<ConsentSource, string> = {
  ONLINE_BOOKING: 'when booking online',
  SALON: 'at the salon',
  EMAIL_LINK: 'from an email',
  IMPORT: 'in a list brought in',
};

interface Choices {
  emailMarketing?: boolean;
  smsMarketing?: boolean;
}

/** The columns to write for what someone chose, given what is on file. */
export function consentChange(
  { emailMarketing: email, smsMarketing: sms }: Choices,
  onFile: Required<Choices> | null,
  from: ConsentSource,
  now: Date = new Date()
) {
  const record = (agreed: boolean) => ({
    at: agreed ? now : null,
    from: agreed ? from : null,
  });
  const changed = (choice: boolean | undefined, before = false) =>
    choice !== undefined && choice !== before;
  return {
    ...(changed(email, onFile?.emailMarketing) && {
      emailMarketing: email,
      emailConsentAt: record(email!).at,
      emailConsentFrom: record(email!).from,
    }),
    ...(changed(sms, onFile?.smsMarketing) && {
      smsMarketing: sms,
      smsConsentAt: record(sms!).at,
      smsConsentFrom: record(sms!).from,
    }),
  };
}
