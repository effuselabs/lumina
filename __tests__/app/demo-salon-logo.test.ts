/**
 * @jest-environment node
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { isPublicRoute } from '@/lib/auth/public-routes';

/**
 * The seeded demo salon has a logo (#158), so its booking page shows the
 * whole storefront. A client is never signed in, so the file must be served
 * without a session, and it must be the one the seed names.
 */
describe("the demo salon's logo", () => {
  const seed = readFileSync(join(process.cwd(), 'prisma/seed.ts'), 'utf8');
  const path = seed.match(/DEMO_SALON_LOGO = '([^']+)'/)?.[1] ?? '';

  it('is a file under public/', () => {
    expect(path).toMatch(/^\//);
    expect(existsSync(join(process.cwd(), 'public', path))).toBe(true);
  });

  it('is reachable without a session', () => {
    expect(isPublicRoute(path)).toBe(true);
  });
});
