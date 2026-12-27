/**
 * @jest-environment node
 */
import { execFileSync } from 'child_process';
import { existsSync, readFileSync } from 'fs';
import { dirname, join } from 'path';

/**
 * Every page says what it is in the browser tab, which is also what a screen
 * reader announces on arrival. The dashboard's all carried the home page's
 * title. The layouts add the salon's name, or Lumina's.
 */

/** Pages with nothing of their own to name, and why. */
const UNTITLED: Record<string, string> = {
  'app/dashboard/page.tsx': 'only redirects',
  'app/dashboard/[businessSlug]/payments/page.tsx': 'only redirects',
  'app/dashboard/[businessSlug]/page.tsx':
    'Today: named by its own layout, since a template skips its folder',
};

const pages = execFileSync('git', [
  'ls-files',
  'app/**/page.tsx',
  'app/page.tsx',
])
  .toString()
  .trim()
  .split('\n');

const TITLED = /export (const metadata|async function generateMetadata)\b/;

const read = (file: string) =>
  existsSync(file) ? readFileSync(file, 'utf8') : '';

describe('page titles', () => {
  it.each(pages.filter(page => !(page in UNTITLED)))('%s has one', page => {
    const beside = join(dirname(page), 'layout.tsx');
    expect(TITLED.test(read(page)) || TITLED.test(read(beside))).toBe(true);
  });

  it('excuses only pages that exist', () => {
    expect(Object.keys(UNTITLED).filter(page => !pages.includes(page))).toEqual(
      []
    );
  });

  it("leaves Lumina's name to the layout, which adds it", () => {
    const twice = pages.filter(page =>
      /title: '[^']*\| Lumina/.test(read(page))
    );
    expect(twice).toEqual([]);
  });
});
