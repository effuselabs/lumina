import { isPublicRoute, isSignedInRoute } from '@/lib/auth/public-routes';
import { execFileSync } from 'child_process';

/**
 * Every page is either public or behind sign-in, by name. One in neither list
 * answers "not found" (middleware.ts).
 */
const pages = execFileSync('git', [
  'ls-files',
  '--cached',
  '--others',
  '--exclude-standard',
  'app',
])
  .toString()
  .split('\n')
  .filter(file => file.endsWith('/page.tsx'))
  .map(file =>
    file
      .replace(/^app/, '')
      .replace(/\/page\.tsx$/, '')
      .replace(/\[\w+\]/g, 'x')
  )
  .map(path => path || '/');

describe('page addresses', () => {
  it.each(pages)('%s is public or asks for sign-in, never both', path => {
    expect(isPublicRoute(path)).toBe(!isSignedInRoute(path));
  });

  it('an address with nothing at it is neither', () => {
    for (const path of [
      '/pricing',
      '/sitemap.xml',
      '/dashboards',
      '/apiary',
      '/wp-login.php',
    ]) {
      expect(isPublicRoute(path)).toBe(false);
      expect(isSignedInRoute(path)).toBe(false);
    }
  });
});
