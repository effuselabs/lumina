import { contentPolicy } from '@/lib/security/content-policy';

const directives = (options: Partial<Parameters<typeof contentPolicy>[0]>) =>
  Object.fromEntries(
    contentPolicy({ nonce: 'abc', development: false, ...options })
      .split('; ')
      .map(directive => {
        const [name, ...sources] = directive.split(' ');
        return [name, sources];
      })
  );

describe('the content policy', () => {
  it('runs only scripts with this request’s nonce, and never eval', () => {
    const scripts = directives({})['script-src'];
    expect(scripts).toContain("'nonce-abc'");
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
  });

  it('lets a page talk to nobody but Lumina', () => {
    expect(directives({})['connect-src']).toEqual(["'self'"]);
    expect(directives({})).not.toHaveProperty('report-uri');
  });

  it.each([
    [
      'https://key@o1.ingest.sentry.io/42',
      'https://o1.ingest.sentry.io',
      'https://o1.ingest.sentry.io/api/42/security/?sentry_key=key',
    ],
    [
      'https://key@errors.example.com/sentry/7',
      'https://errors.example.com',
      'https://errors.example.com/sentry/api/7/security/?sentry_key=key',
    ],
  ])(
    'reports to Sentry where there is one: %s',
    (sentryDsn, origin, reports) => {
      const policy = directives({ sentryDsn });
      expect(policy['connect-src']).toEqual(["'self'", origin]);
      expect(policy['report-uri']).toEqual([reports]);
    }
  );

  it.each(['', 'not an address', 'https://example.com/42'])(
    'ignores a DSN it can’t read: "%s"',
    sentryDsn => {
      expect(directives({ sentryDsn })).toEqual(directives({}));
    }
  );
});
