/**
 * @jest-environment node
 */
import { addCSRFTokenToResponse } from '@/lib/security/public-booking-csrf';
import { NextRequest, NextResponse } from 'next/server';

const environment = process.env;
afterEach(() => {
  process.env = environment;
  jest.resetModules();
});

async function cookieFrom(env: Record<string, string>) {
  process.env = { ...environment, NODE_ENV: 'production', ...env };
  let add: typeof addCSRFTokenToResponse = addCSRFTokenToResponse;
  await jest.isolateModulesAsync(async () => {
    add = (await import('@/lib/security/public-booking-csrf'))
      .addCSRFTokenToResponse;
  });
  const request = new NextRequest('http://localhost/api/public/booking/x');
  return add(NextResponse.json({}), request).headers.get('set-cookie');
}

it('signs with the sign-in secret when its own is blank, as .env.example ships it', async () => {
  const cookie = await cookieFrom({
    PUBLIC_BOOKING_CSRF_SECRET: '',
    NEXTAUTH_SECRET: 'a-test-secret',
    NEXTAUTH_URL: 'https://salon.example.com',
  });
  expect(cookie).toMatch(/^csrf-token=.+; Secure/);
});

it('still refuses to run with no secret at all', async () => {
  await expect(
    cookieFrom({ PUBLIC_BOOKING_CSRF_SECRET: '', NEXTAUTH_SECRET: '' })
  ).rejects.toThrow(/must be set in production/);
});

it('gives a server on plain http a cookie Safari keeps', async () => {
  const cookie = await cookieFrom({
    NEXTAUTH_SECRET: 'a-test-secret',
    NEXTAUTH_URL: 'http://localhost:3000',
  });
  expect(cookie).not.toContain('Secure');
});
