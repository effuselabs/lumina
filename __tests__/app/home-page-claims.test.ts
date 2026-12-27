import {
  LANES,
  SUBJECTS,
  beforeLaunch,
  planned,
  works,
} from '@/lib/site/progress';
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
    'components/home/planned-features.tsx',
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
  it('links everything left before launch to its issue, and nothing twice', () => {
    expect(beforeLaunch.filter(item => !item.issue)).toEqual([]);
    const issues = [...beforeLaunch, ...planned].flatMap(
      item => item.issue ?? []
    );
    expect(new Set(issues).size).toBe(issues.length);
  });

  /**
   * A feature gets its issue when work on it is near, so what holds the rest
   * is the plan: the same names, sizes and order of things, in both places.
   */
  it('plans what docs/PLAN.md plans, at the same size and time', () => {
    const plan = readFileSync(join(process.cwd(), 'docs/PLAN.md'), 'utf8');
    const listed = (['next', 'later'] as const).flatMap(when => {
      const heading = when === 'next' ? '\n### Next\n' : '\n### Later\n';
      const section = plan.split(heading)[1]?.split('\n### ')[0] ?? '';
      return [
        ...section.matchAll(/^\|(?: \d+ +\|)? ([^|]+?) +\| ([SML]) +\|/gm),
      ].map(([, title, size]) => `${when} ${size} ${title}`);
    });
    expect(listed.length).toBeGreaterThan(0);
    expect(
      planned
        .map(
          ({ when, size, title }) => `${when} ${size[0].toUpperCase()} ${title}`
        )
        .sort()
    ).toEqual(listed.sort());
  });

  it('has something next and something later for every subject', () => {
    for (const { id } of SUBJECTS) {
      const about = planned.filter(feature => feature.subject === id);
      expect(new Set(about.map(feature => feature.when)).size).toBe(2);
    }
  });

  it('has something for everyone in what works', () => {
    for (const lane of LANES) {
      expect(works.some(item => item.lane === lane.id)).toBe(true);
    }
  });
});
