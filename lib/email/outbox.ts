import { mkdir, readFile, readdir, rename, writeFile } from 'fs/promises';
import path from 'path';
import type { EmailMessage } from './types';

/**
 * A mailbox on disk, for tests.
 *
 * End-to-end tests need to see the emails the app sends without a real inbox:
 * a third-party inbox makes a spec flaky for reasons unrelated to the product,
 * and until the sending domain is verified (#120) nothing would arrive anyway.
 * With `EMAIL_TRANSPORT=outbox`, every email the app sends is written here as
 * one JSON file instead of going to Resend, and the test reads it back.
 *
 * A directory rather than an in-memory list or an HTTP endpoint, because the
 * app and the test are separate processes, and an endpoint would be one more
 * route that must never be reachable in production.
 *
 * This module is shared by both sides — the provider writes, the e2e helpers
 * read — so the file format is defined exactly once.
 */

/** One email as the test sees it. */
export interface OutboxEmail {
  id: string;
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  templateType: EmailMessage['templateType'];
  businessId: string;
  metadata: Record<string, unknown>;
  headers: Record<string, string>;
  /** ISO timestamp of when the app handed it over. */
  sentAt: string;
}

/** Relative to the app's working directory unless absolute. */
const DEFAULT_OUTBOX_DIR = '.email-outbox';

export function outboxDir(
  env: Record<string, string | undefined> = process.env
): string {
  return path.resolve(env.EMAIL_OUTBOX_DIR || DEFAULT_OUTBOX_DIR);
}

export function toOutboxEmail(
  message: EmailMessage,
  sentAt: Date
): OutboxEmail {
  return {
    id: message.id,
    to: message.to,
    from: message.from,
    subject: message.subject,
    html: message.html,
    text: message.text,
    templateType: message.templateType,
    businessId: message.businessId,
    metadata: message.metadata,
    headers: message.headers ?? {},
    sentAt: sentAt.toISOString(),
  };
}

/**
 * Write one email. Written to a temporary name and renamed into place, so a
 * reader polling the directory never parses half a file.
 */
export async function writeToOutbox(
  dir: string,
  email: OutboxEmail
): Promise<string> {
  await mkdir(dir, { recursive: true });
  const name = `${Date.parse(email.sentAt)}-${email.id}.json`;
  const final = path.join(dir, name);
  const partial = path.join(dir, `.${name}.partial`);
  await writeFile(partial, JSON.stringify(email, null, 2), 'utf8');
  await rename(partial, final);
  return final;
}

/** Every email in the outbox, oldest first. An absent directory is empty. */
export async function readOutbox(dir: string): Promise<OutboxEmail[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }

  const files = names.filter(name => name.endsWith('.json')).sort();
  return Promise.all(
    files.map(
      async name =>
        JSON.parse(await readFile(path.join(dir, name), 'utf8')) as OutboxEmail
    )
  );
}
