/**
 * @jest-environment node
 */
import {
  secureCookies,
  servesOnlyThisComputer,
} from '@/lib/security/served-over';

const production = (NEXTAUTH_URL?: string) => ({
  NODE_ENV: 'production',
  NEXTAUTH_URL,
});

describe('secureCookies', () => {
  it('is on in production, whatever the address says short of plain http', () => {
    expect(secureCookies(production('https://uselumina.app'))).toBe(true);
    expect(secureCookies(production())).toBe(true);
    expect(secureCookies(production('not an address'))).toBe(true);
  });

  it('is off where the browser would drop the cookie', () => {
    expect(secureCookies(production('http://localhost:3000'))).toBe(false);
    expect(secureCookies(production('http://192.168.1.20:3000'))).toBe(false);
    expect(secureCookies({ NODE_ENV: 'development' })).toBe(false);
  });
});

describe('servesOnlyThisComputer', () => {
  it('knows localhost, and nothing that only looks like it', () => {
    expect(servesOnlyThisComputer(production('http://localhost:3000'))).toBe(
      true
    );
    expect(servesOnlyThisComputer(production('http://127.0.0.1:3000'))).toBe(
      true
    );
    for (const address of [
      undefined,
      'https://uselumina.app',
      'https://localhost.example.com',
      'http://192.168.1.20:3000',
    ]) {
      expect(servesOnlyThisComputer(production(address))).toBe(false);
    }
  });
});
