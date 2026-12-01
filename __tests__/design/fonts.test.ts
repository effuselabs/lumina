import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

/**
 * The typefaces are committed (#155): nothing fetches a font from Google at
 * build time, and Fraunces stays inside the size the spec allowed it
 * (docs/visual-language.md: one weight, Latin, at most 20 KB).
 */

const ROOT = process.cwd();
const FONTS = join(ROOT, 'app/fonts');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (name === 'node_modules' || name.startsWith('.')) return [];
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('fonts', () => {
  it('are never fetched from Google', () => {
    const offenders = ['app', 'components', 'lib']
      .flatMap(dir => sources(join(ROOT, dir)))
      .filter(file =>
        /from ['"]next\/font\/google['"]/.test(readFileSync(file, 'utf8'))
      )
      .map(file => file.slice(ROOT.length + 1));
    expect(offenders).toEqual([]);
  });

  it('point only at files that are committed', () => {
    const module = readFileSync(join(FONTS, 'index.ts'), 'utf8');
    const files = [...module.matchAll(/src: '\.\/([^']+)'/g)].map(m => m[1]);
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const file of files) {
      expect(statSync(join(FONTS, file)).size).toBeGreaterThan(0);
    }
  });

  it('keep Fraunces to one Latin weight of at most 20 KB', () => {
    const fraunces = readdirSync(FONTS).filter(name =>
      name.startsWith('fraunces')
    );
    expect(fraunces).toEqual(['fraunces-latin-400.woff2']);
    expect(statSync(join(FONTS, fraunces[0])).size).toBeLessThanOrEqual(
      20 * 1024
    );
  });

  it('carry their licence', () => {
    const licence = readFileSync(join(FONTS, 'OFL.txt'), 'utf8');
    expect(licence).toContain('SIL Open Font License, Version 1.1');
    expect(licence).toContain('Inter Project Authors');
    expect(licence).toContain('Fraunces Project Authors');
  });
});
