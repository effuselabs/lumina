import { expect } from '@playwright/test';
import path from 'path';
import { type OutboxEmail, readOutbox } from '../../lib/email/outbox';

/**
 * Read the email the app sent during a test.
 *
 * `playwright.config.ts` starts the dev server with `EMAIL_TRANSPORT=outbox`,
 * so instead of going to Resend every email is written as a file in this
 * directory (`lib/email/outbox.ts`). A spec asks for the one it expects:
 *
 * ```ts
 * const email = await waitForEmail({
 *   to: client.email,
 *   templateType: 'booking_confirmation',
 * });
 * expect(email.text).toContain(confirmationNumber);
 * ```
 *
 * Filter on an address unique to the run — a timestamped client, a freshly
 * signed-up owner — rather than clearing the outbox: the two browser projects
 * run at the same time and share it. Password reset (#166) reads its link the
 * same way.
 */
export const E2E_OUTBOX_DIR = path.resolve(__dirname, '../../.email-outbox');

export interface EmailQuery {
  to: string;
  templateType?: OutboxEmail['templateType'];
  /** Narrow further, e.g. to one appointment. */
  where?: (email: OutboxEmail) => boolean;
}

function matches(query: EmailQuery) {
  return (email: OutboxEmail) =>
    email.to.toLowerCase() === query.to.toLowerCase() &&
    (!query.templateType || email.templateType === query.templateType) &&
    (!query.where || query.where(email));
}

/** Every matching email so far, oldest first. */
async function emailsTo(query: EmailQuery): Promise<OutboxEmail[]> {
  return (await readOutbox(E2E_OUTBOX_DIR)).filter(matches(query));
}

/**
 * The newest matching email, waiting for it to arrive.
 *
 * Emails are sent after the response that triggered them is already on its
 * way, so the test can get here first; polling covers that.
 */
export async function waitForEmail(
  query: EmailQuery,
  timeout = 15_000
): Promise<OutboxEmail> {
  let found: OutboxEmail | undefined;

  await expect
    .poll(
      async () => {
        found = (await emailsTo(query)).at(-1);
        return Boolean(found);
      },
      {
        message:
          `an email${query.templateType ? ` (${query.templateType})` : ''} ` +
          `to ${query.to} in ${E2E_OUTBOX_DIR}. If none arrive at all, the ` +
          'dev server was probably started without EMAIL_TRANSPORT=outbox — ' +
          'locally, Playwright reuses a server that is already running.',
        timeout,
      }
    )
    .toBe(true);

  return found!;
}
