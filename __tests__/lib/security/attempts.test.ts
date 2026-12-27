/** @jest-environment node */
import { clientAddress } from '@/lib/security/client-address';
import { signInLimits } from '@/lib/security/attempts';

/**
 * What a sign-in try is counted against. The counting itself is one SQL
 * statement, held by e2e/sign-in-limits.spec.ts against a real database.
 */

jest.mock('@/lib/prisma', () => ({ prisma: {} }));

describe('where a request came from', () => {
  it.each([
    [
      { 'x-real-ip': '203.0.113.9', 'x-forwarded-for': '1.1.1.1' },
      '203.0.113.9',
    ],
    // The first entry is the sender's own claim; the last, the proxy's.
    [{ 'x-forwarded-for': '1.1.1.1, 203.0.113.9' }, '203.0.113.9'],
    [{}, null],
  ])('%j is %s', (headers, address) => {
    expect(clientAddress(new Headers(headers))).toBe(address);
  });
});

describe('sign-in limits', () => {
  const keys = (email: string, address: string | null) =>
    signInLimits(email, address).map(limit => limit.key);

  it('count one account however its email is typed', () => {
    expect(keys(' Owner@Example.com ', 'a')).toEqual(
      keys('owner@example.com', 'a')
    );
  });

  it('let no single address reach the account’s own limit', () => {
    const [pair, , account] = signInLimits('owner@example.com', 'a');
    expect(pair.most).toBeLessThan(account.most);
  });

  it('don’t count everyone as one address when there is none', () => {
    expect(signInLimits('owner@example.com', null)).toHaveLength(2);
  });
});
