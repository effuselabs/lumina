import { LANES, afterLaunch, beforeLaunch, works } from '@/lib/site/progress';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * The home page claimed a 24% revenue increase, 8.5 hours saved weekly and
 * 89% client retention — twice — and quoted "Sarah Chen, Owner, Bloom Beauty
 * Salon". There are no customers yet, so none of it came from anywhere (#128).
 * The page may say what Lumina does; it may not report results nobody
 * measured, or quote people who do not exist.
 */
describe('the home page', () => {
  const source = [
    'app/page.tsx',
    'components/home/progress-sheet.tsx',
    'lib/site/progress.ts',
  ]
    .map(file => readFileSync(join(process.cwd(), file), 'utf8'))
    .join('\n')
    // A colour's 55% is not a claim.
    .replace(/className="[^"]*"/g, '');

  it('reports no results', () => {
    expect(source).not.toMatch(/\d+(\.\d+)?\s*%/);
    expect(source).not.toMatch(/\d+(\.\d+)?\s*(hrs|hours)\b/i);
    expect(source).not.toMatch(/StatCard/);
  });

  it('quotes no customers', () => {
    expect(source).not.toMatch(/<blockquote/);
    expect(source).not.toMatch(/Sarah Chen|Bloom Beauty/);
    expect(source).not.toMatch(/Proven Results|Real results from/);
  });

  /** What isn't built is only a plan if someone can go and see it (#243). */
  it('links everything unfinished to its issue, and nothing twice', () => {
    const unfinished = [...beforeLaunch, ...afterLaunch];
    expect(unfinished.filter(item => !item.issue)).toEqual([]);
    const issues = unfinished.map(item => item.issue);
    expect(new Set(issues).size).toBe(issues.length);
  });

  it('has something for everyone in what works', () => {
    for (const lane of LANES) {
      expect(works.some(item => item.lane === lane.id)).toBe(true);
    }
  });
});
