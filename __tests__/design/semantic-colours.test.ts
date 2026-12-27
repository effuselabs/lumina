import { readFileSync } from 'fs';
import { join } from 'path';
import postcss, { type AtRule, type Rule } from 'postcss';
import { theme } from '@/lib/design/tailwind-theme';
import {
  bookThemed,
  categoryHues,
  cssVariables,
  palette,
  statusTheme,
  themed as themedColours,
} from '@/lib/design/tokens';

const themed = themedColours();

/**
 * Stage 2 (#155) moved every themed colour onto the gold-on-ink palette.
 * Each name has one role, and these hold the role to its palette value in
 * both themes, so a later edit to one cannot drift from the palette.
 */
const ROLE = {
  canvas: 'canvas',
  surface: 'surface',
  'surface-muted': 'canvas',
  'surface-sunken': 'sunken',
  'surface-raised': 'raised',
  'surface-strong': 'line',
  'surface-dim': 'lineStrong',
  'ink-strong': 'inkStrong',
  'ink-deep': 'inkStrong',
  'ink-brand': 'inkStrong',
  'ink-gold': 'gold',
  ink: 'ink',
  'ink-soft': 'inkSoft',
  'ink-muted': 'inkMuted',
  'ink-faint': 'inkFaint',
  line: 'line',
  'line-strong': 'lineStrong',
  'line-control': 'lineControl',
} as const;

describe('themed colours', () => {
  it.each(Object.entries(ROLE))("%s is the palette's %s", (name, role) => {
    const value = themed[name as keyof typeof themed];
    expect(value.light).toBe(palette.light[role]);
    expect(value.dark).toBe(palette.dark[role]);
  });

  it.each(['success', 'warning', 'error', 'info'] as const)(
    'the %s message colours are statusTheme',
    status => {
      for (const part of ['tint', 'line', 'ink'] as const) {
        const value = themed[`${part}-${status}`];
        expect(value.light).toBe(statusTheme.light[status][part]);
        expect(value.dark).toBe(statusTheme.dark[status][part]);
      }
    }
  );

  it('gives every themed name a role or a fill', () => {
    const fills = Object.keys(themed).filter(
      name =>
        !(name in ROLE) &&
        !name.startsWith('gold') &&
        name !== 'focus' &&
        !name.startsWith('hue-') &&
        !/-(success|warning|error|info)$/.test(name)
    );
    // line-soft is the one quiet line: sunken in light, raised in dark.
    expect(fills).toEqual(['line-soft']);
  });

  it("takes the calendar's hues from categoryHues, all eight", () => {
    const hues = Object.keys(themed).filter(name => name.startsWith('hue-'));
    expect(hues).toEqual(Object.keys(categoryHues).map(name => `hue-${name}`));
    for (const [name, hue] of Object.entries(categoryHues)) {
      expect(themed[`hue-${name}` as keyof typeof themed]).toEqual({
        light: hue.light,
        dark: hue.dark,
      });
    }
  });

  it('are Tailwind colours pointing at their --ui-* properties', () => {
    const resolved = theme.colors as Record<string, Record<string, string>>;
    expect(resolved.surface.muted).toBe('var(--ui-surface-muted)');
    expect(resolved.ink.DEFAULT).toBe('var(--ui-ink)');
    expect(resolved.ink.strong).toBe('var(--ui-ink-strong)');
    expect(resolved.line.DEFAULT).toBe('var(--ui-line)');
  });

  it('switch in app/tokens.css: .dark after :root, outside any layer', () => {
    const css = readFileSync(join(process.cwd(), 'app/tokens.css'), 'utf8');
    const rules: Rule[] = [];
    postcss.parse(css).walkRules(rule => {
      if (rule.some(n => n.type === 'decl' && n.prop.startsWith('--ui-'))) {
        rules.push(rule);
      }
    });
    // The third takes gold off /book (bookThemed), in either theme.
    expect(rules.map(rule => rule.selector)).toEqual([
      ':root',
      '.dark',
      ':root:has([data-book])',
    ]);
    // `.dark` is for screens only: every page prints light (#252).
    expect(
      rules.map(({ parent }) =>
        parent?.type === 'atrule' ? (parent as AtRule).params : parent?.type
      )
    ).toEqual(['root', 'not print', 'root']);
  });
});

describe('/book without gold', () => {
  const remap: Record<string, string> = bookThemed();
  const ui = Object.keys(themed).map(name => `--ui-${name}`);

  it('takes every gold role and the focus ring to ink', () => {
    const gold = ui.filter(name => /gold|focus/.test(name));
    expect(gold.filter(name => !(name in remap))).toEqual([]);
  });

  it('names only properties that exist, and points them at ink', () => {
    const defined = new Set([...ui, ...Object.keys(cssVariables())]);
    expect(Object.keys(remap).filter(name => !defined.has(name))).toEqual([]);
    expect(
      Object.values(remap).filter(
        name => !/^--ui-(ink|ink-strong|canvas)$/.test(name)
      )
    ).toEqual([]);
  });
});
