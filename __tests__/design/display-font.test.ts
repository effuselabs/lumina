import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { dirname, join, relative } from 'path';

/*
 * A page set in `font-display` must sit under `displayFont`
 * (app/fonts/display.ts). Without it the root's Fraunces is never preloaded
 * and, being `display: optional`, is used only if it happens to arrive within
 * the first moment: the headings come out in Times on one load and Fraunces on
 * the next. The onboarding page shipped that way once, and the design-system
 * page did until its screenshot failed one CI run in twenty.
 *
 * "Set in font-display" is read from the page and from what it imports
 * directly, which is where every display heading so far has lived.
 */

const ROOT = process.cwd();
const APP = join(ROOT, 'app');

/**
 * /book never preloads Fraunces, on purpose: it is the page a client opens on
 * a phone, and its first load has a budget (e2e/budgets.spec.ts). Its ticket
 * takes Fraunces when it is there and the fallback when it is not.
 */
const NEVER_PRELOADED = ['app/book/[businessId]/page.tsx'];

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name === 'page.tsx' ? [path] : [];
  });
}

/** The page's own source and the source of each module it imports. */
function sourcesOf(page: string): string[] {
  const own = readFileSync(page, 'utf8');
  const imported = [...own.matchAll(/from '((?:@\/|\.)[^']+)'/g)]
    .map(([, spec]) =>
      spec.startsWith('@/')
        ? join(ROOT, spec.slice(2))
        : join(dirname(page), spec)
    )
    .flatMap(base => [`${base}.tsx`, `${base}.ts`, join(base, 'index.tsx')])
    .filter(existsSync);
  return [own, ...imported.map(file => readFileSync(file, 'utf8'))];
}

/** The page, then each layout above it up to app/. */
function holders(page: string): string[] {
  const found = [page];
  for (let dir = dirname(page); dir.startsWith(APP); dir = dirname(dir)) {
    const layout = join(dir, 'layout.tsx');
    if (existsSync(layout)) found.push(layout);
  }
  return found;
}

describe('the display face', () => {
  const all = pages(APP);

  it('is preloaded wherever a page is set in it', () => {
    const unheld = all
      .filter(page => sourcesOf(page).some(src => src.includes('font-display')))
      .filter(
        page =>
          !holders(page).some(file =>
            /\bdisplayFont\b/.test(readFileSync(file, 'utf8'))
          )
      )
      .map(page => relative(ROOT, page))
      .filter(page => !NEVER_PRELOADED.includes(page));
    expect(unheld).toEqual([]);
  });

  it('is found on the pages known to use it, so the check reads anything', () => {
    const using = all
      .filter(page => sourcesOf(page).some(src => src.includes('font-display')))
      .map(page => relative(ROOT, page));
    expect(using).toEqual(
      expect.arrayContaining([
        'app/design-system/page.tsx',
        'app/onboarding/page.tsx',
        'app/dashboard/[businessSlug]/staff/page.tsx',
        ...NEVER_PRELOADED,
      ])
    );
  });
});
