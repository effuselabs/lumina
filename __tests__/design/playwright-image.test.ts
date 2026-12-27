import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * CI's browser jobs take their browsers from Playwright's own image, and a
 * different Playwright can't find them there. So the image moves with the
 * version in package-lock.json, or this fails before CI does.
 */
it('runs CI’s browsers from the installed Playwright’s image', () => {
  const read = (path: string) =>
    readFileSync(join(process.cwd(), path), 'utf8');
  const lock = JSON.parse(read('package-lock.json')) as {
    packages: Record<string, { version: string }>;
  };
  const { version } = lock.packages['node_modules/@playwright/test'];
  const images = read('.github/workflows/ci.yml').match(
    /mcr\.microsoft\.com\/playwright:\S+/g
  );
  expect(images).toEqual([
    `mcr.microsoft.com/playwright:v${version}-noble`,
    `mcr.microsoft.com/playwright:v${version}-noble`,
  ]);
});
