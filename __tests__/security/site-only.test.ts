import { isSiteOnly, isSitePath } from '@/lib/site/site-only';

/**
 * The home page on its own at a public address (lib/site/site-only.ts). A
 * fresh Lumina gives the owner's account to whoever signs up first, so one
 * more path getting through here would be an open door.
 */
describe('a deployment that serves only the home page', () => {
  it('is one only when told so exactly', () => {
    expect(isSiteOnly({ SITE_ONLY: 'true' })).toBe(true);
    for (const value of [undefined, '', 'false', '1', 'TRUE', 'yes']) {
      expect(isSiteOnly({ SITE_ONLY: value })).toBe(false);
    }
  });

  it('serves the page, its images and the health check', () => {
    for (const path of [
      '/',
      '/icon.svg',
      '/opengraph-image.png',
      '/robots.txt',
    ])
      expect(isSitePath(path)).toBe(true);
    expect(isSitePath('/api/health')).toBe(true);
  });

  it('serves nothing else, not even what is public elsewhere', () => {
    for (const path of [
      '/auth/signin',
      '/auth/signup',
      '/api/auth/register',
      '/api/auth/session',
      '/api/health/',
      '/api/health/anything',
      '/api/public/booking/some-salon',
      '/api/cron/reminders',
      '/book/some-salon',
      '/dashboard/some-salon',
      '/design-system',
      '/onboarding',
      '//',
    ])
      expect(isSitePath(path)).toBe(false);
  });
});
