/**
 * @jest-environment node
 */
import { readOutbox } from '@/lib/email/outbox';
import { OutboxEmailProvider } from '@/lib/email/outbox-provider';
import {
  canSendEmail,
  createEmailProvider,
  emailTransport,
  mayEmail,
} from '@/lib/email/provider';
import { ResendEmailProvider } from '@/lib/email/resend-provider';
import type { EmailMessage } from '@/lib/email/types';
import { mkdtemp, rm } from 'fs/promises';
import { tmpdir } from 'os';
import path from 'path';

/**
 * The test mailbox the end-to-end suite reads email from (#165).
 *
 * What matters most here is the negative space: the outbox must never be
 * selected by accident in production, and a typo in the variable must not
 * quietly send real email from a test run.
 */

const message = (overrides: Partial<EmailMessage> = {}): EmailMessage => ({
  id: 'msg-1',
  businessId: 'salon-1',
  to: 'client@example.com',
  from: 'noreply@mail.uselumina.app',
  subject: 'Appointment Confirmed - Studio',
  html: '<p>See you soon</p>',
  text: 'See you soon',
  templateType: 'booking_confirmation',
  metadata: { appointmentId: 'appt-1' },
  priority: 'high',
  attemptCount: 0,
  maxAttempts: 3,
  scheduledAt: new Date('2026-11-30T12:00:00Z'),
  createdAt: new Date('2026-11-30T12:00:00Z'),
  ...overrides,
});

describe('emailTransport', () => {
  it('sends through Resend unless told otherwise', () => {
    expect(emailTransport({})).toBe('resend');
    expect(emailTransport({ EMAIL_TRANSPORT: '' })).toBe('resend');
    expect(emailTransport({ EMAIL_TRANSPORT: 'resend' })).toBe('resend');
  });

  it('uses the outbox when asked, outside production', () => {
    expect(
      emailTransport({ EMAIL_TRANSPORT: 'outbox', NODE_ENV: 'development' })
    ).toBe('outbox');
    expect(
      emailTransport({ EMAIL_TRANSPORT: 'outbox', NODE_ENV: 'test' })
    ).toBe('outbox');
  });

  it('refuses the outbox in production, where nobody would be emailed', () => {
    expect(() =>
      emailTransport({ EMAIL_TRANSPORT: 'outbox', NODE_ENV: 'production' })
    ).toThrow(/cannot be used in production/);
    expect(() =>
      emailTransport({
        EMAIL_TRANSPORT: 'outbox',
        NODE_ENV: 'production',
        NEXTAUTH_URL: 'https://localhost.example.com',
      })
    ).toThrow(/cannot be used in production/);
  });

  it('allows it for a production build only this computer can reach', () => {
    expect(
      emailTransport({
        EMAIL_TRANSPORT: 'outbox',
        NODE_ENV: 'production',
        NEXTAUTH_URL: 'http://localhost:3000',
      })
    ).toBe('outbox');
  });

  it('refuses an unknown transport rather than falling back to real email', () => {
    expect(() => emailTransport({ EMAIL_TRANSPORT: 'outbx' })).toThrow(
      /Unknown EMAIL_TRANSPORT "outbx"/
    );
  });
});

describe('createEmailProvider', () => {
  it('builds the outbox provider for EMAIL_TRANSPORT=outbox', () => {
    const provider = createEmailProvider(
      {},
      { EMAIL_TRANSPORT: 'outbox', NODE_ENV: 'test' }
    );
    expect(provider).toBeInstanceOf(OutboxEmailProvider);
  });

  it('builds Resend otherwise, which still demands its key', () => {
    expect(
      createEmailProvider({}, { RESEND_API_KEY: 're_test_key' })
    ).toBeInstanceOf(ResendEmailProvider);
    expect(() => createEmailProvider({}, {})).toThrow(/API key is required/);
  });
});

describe('who a server may email', () => {
  const listed = {
    EMAIL_RECIPIENTS: 'owner@salon.test, Desk@Salon.test',
    RESEND_API_KEY: 're_test_key',
  };

  it('is nobody until it is set', () => {
    expect(mayEmail('owner@salon.test', {})).toBe(false);
    expect(mayEmail('owner@salon.test', { EMAIL_RECIPIENTS: ' ' })).toBe(false);
    expect(canSendEmail({ RESEND_API_KEY: 're_test_key' })).toBe(false);
    expect(canSendEmail(listed)).toBe(true);
  });

  it('is anyone only when it says so', () => {
    expect(mayEmail('x@y.test', { EMAIL_RECIPIENTS: 'anyone' })).toBe(true);
    expect(mayEmail('x@y.test', { EMAIL_RECIPIENTS: 'anyone, a@b.test' })).toBe(
      false
    );
  });

  it('matches a listed address whatever its case, and its + aliases', () => {
    expect(mayEmail('desk@salon.test', listed)).toBe(true);
    expect(mayEmail('owner+client@salon.test', listed)).toBe(true);
  });

  it('refuses addresses that only look like a listed one', () => {
    for (const address of [
      'stranger@salon.test',
      'owner@salon.test.evil.test',
      'notowner@salon.test',
      'owner@salon.test,x@y.test',
      'x+owner@salon.test',
      'owner+x,stranger@salon.test',
    ]) {
      expect(mayEmail(address, listed)).toBe(false);
    }
  });

  it('never reaches Resend for an address that is not listed', async () => {
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const request = jest.spyOn(globalThis, 'fetch').mockImplementation(
      async () =>
        new Response(JSON.stringify({ id: 'sent-1' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    );

    const provider = createEmailProvider({}, listed);
    const refused = await provider.send(message({ to: 'stranger@y.test' }));
    expect(refused).toMatchObject({
      success: false,
      error: expect.stringContaining('EMAIL_RECIPIENTS'),
    });
    expect(request).not.toHaveBeenCalled();

    const sent = await provider.send(message({ to: 'owner@salon.test' }));
    expect(sent.success).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });
});

describe('OutboxEmailProvider', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'lumina-outbox-'));
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await rm(dir, { recursive: true, force: true });
  });

  it('writes each email where the test can read it back, oldest first', async () => {
    let clock = Date.parse('2026-11-30T12:00:00Z');
    const provider = new OutboxEmailProvider({
      dir,
      now: () => new Date((clock += 1000)),
    });

    await provider.send(message({ id: 'first', to: 'a@example.com' }));
    await provider.send(message({ id: 'second', to: 'b@example.com' }));

    const emails = await readOutbox(dir);
    expect(emails.map(email => [email.id, email.to])).toEqual([
      ['first', 'a@example.com'],
      ['second', 'b@example.com'],
    ]);
    expect(emails[0]).toMatchObject({
      subject: 'Appointment Confirmed - Studio',
      text: 'See you soon',
      templateType: 'booking_confirmation',
      businessId: 'salon-1',
      metadata: { appointmentId: 'appt-1' },
      sentAt: '2026-11-30T12:00:01.000Z',
    });
  });

  it('rejects what Resend would reject, so a green test means a sendable email', async () => {
    const provider = new OutboxEmailProvider({ dir });
    jest.spyOn(console, 'error').mockImplementation(() => {});

    const result = await provider.send(message({ to: 'not-an-address' }));

    expect(result.success).toBe(false);
    expect(await readOutbox(dir)).toEqual([]);
  });

  it('reads a missing outbox as empty', async () => {
    expect(await readOutbox(path.join(dir, 'never-created'))).toEqual([]);
  });
});
