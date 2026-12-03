/**
 * @jest-environment node
 */
import postcss from 'postcss';
import {
  markupClasses,
  read,
  sourceFiles,
  sourceTokens,
} from './support/stylesheet';

/**
 * The design audit (#212): every class the old design left in the two
 * hand-written stylesheets, and every primitive no screen uses yet, with its
 * verdict. What was cut is gone; what is left is here, named to the stage
 * whose rebuild retires it. Nothing else may be added to these stylesheets:
 * new styling goes through lib/design/tokens.ts.
 *
 * The lists only shrink. A class whose last user is rebuilt fails "is still
 * defined" until its line here and its rule in the stylesheet are deleted in
 * the same pull request. Phase 6 is done when REFRESH is empty.
 */

const STYLESHEETS = ['app/globals.css', 'app/tailwind-3-components.css'];

type Stage =
  | 'design-system' // 4b, the design-system page as the reference (#212)
  | '5c' // Calendar (#160)
  | '5d' // Today, My day (#161)
  | '5h' // Home page (#210)
  | '5g'; // Everything else (#164)

/** Old classes still in use, by the stage that rebuilds their last user. */
const REFRESH: Record<Stage, string[]> = {
  'design-system': [
    'bg-error',
    'bg-success',
    'bg-warning',
    'border-error',
    'border-success',
    'border-warning',
    'text-error',
  ],
  '5c': ['bg-lumina-coral', 'border-lumina-coral'],
  '5d': [
    'dashboard-charts-grid',
    'in-view',
    'link-stat-card-action',
    'quick-action-card',
    'quick-action-card-primary',
    'quick-action-content',
    'quick-action-description',
    'quick-action-icon',
    'quick-action-icon-container',
    'quick-action-link',
    'quick-action-link-arrow',
    'quick-action-link-content',
    'quick-action-link-icon',
    'quick-action-title',
    'quick-actions-container',
    'quick-actions-grid',
    'quick-actions-header',
    'quick-actions-secondary',
    'schedule-card',
    'schedule-card-count-badge',
    'schedule-card-count-number',
    'schedule-card-footer',
    'schedule-card-header',
    'schedule-empty-icon',
    'schedule-empty-state',
    'schedule-empty-subtitle',
    'schedule-empty-title',
    'schedule-item-client',
    'schedule-item-client-name',
    'schedule-item-content',
    'schedule-item-duration',
    'schedule-item-meta',
    'schedule-item-primary',
    'schedule-item-professional',
    'schedule-item-service',
    'schedule-item-skeleton',
    'schedule-item-staff',
    'schedule-item-staff-icon',
    'schedule-item-staff-info',
    'schedule-item-status-bar',
    'schedule-item-time',
    'schedule-item-time-block',
    'schedule-item-time-icon',
    'schedule-items',
    'schedule-overflow',
    'schedule-overflow-text',
    'stat-card',
    'stat-card-action-icon',
    'stat-card-animated',
    'stat-card-change',
    'stat-card-change-decrease',
    'stat-card-change-increase',
    'stat-card-change-indicator',
    'stat-card-change-neutral',
    'stat-card-change-placeholder',
    'stat-card-compact',
    'stat-card-content',
    'stat-card-footer',
    'stat-card-header',
    'stat-card-icon',
    'stat-card-icon-container',
    'stat-card-large',
    'stat-card-loading',
    'stat-card-progress',
    'stat-card-skeleton-action',
    'stat-card-skeleton-change',
    'stat-card-skeleton-icon',
    'stat-card-skeleton-title',
    'stat-card-skeleton-value',
    'stat-card-title',
    'stat-card-value',
    'stat-card-value-counting',
    'stat-card-value-enhanced',
    'status-completed',
    'status-in-progress',
    'status-upcoming',
  ],
  '5h': [
    'animate-delay-100',
    'animate-delay-200',
    'animate-delay-300',
    'aspect-video',
    'badge-lumina-coral',
    'badge-lumina-gold',
    'bg-deep-teal',
    'bg-info-subtle',
    'bg-lumina-section',
    'bg-success-subtle',
    'bg-surface-translucent',
    'bg-warning-subtle',
    'border-lumina-gold-subtle',
    'btn-social',
    'check-success-bg',
    'feature-card',
    'feature-icon-bg',
    'footer-border',
    'footer-link',
    'footer-text-muted',
    'footer-text-secondary',
    'footer-text-subtle',
    'grid-auto-fill',
    'grid-auto-fit',
    'grid-cards',
    'grid-cards-compact',
    'grid-cards-dense',
    'grid-cards-large',
    'grid-container',
    'grid-dashboard-stats',
    'grid-debug',
    'grid-list',
    'hero-bg-gradient',
    'hero-radial-bg',
    'nav-enhanced',
    'page-bg-gradient',
    'progress-info',
    'progress-info-icon',
    'progress-success',
    'progress-success-icon',
    'progress-warning',
    'progress-warning-icon',
    'section-bg-clarity-blue',
    'section-bg-gradient-coral',
    'section-bg-lavender-mist',
    'section-bg-sage-green',
    'section-bg-soft-peach',
    'section-bg-white',
    'section-py-lg',
    'section-py-md',
    'section-py-xl',
    'text-gradient-lumina',
    'text-info',
    'text-semantic-info',
    'text-semantic-success',
    'text-semantic-warning',
    'text-success',
    'text-warning',
  ],
  '5g': [
    'bg-lumina-gradient',
    'bg-lumina-gradient-hover',
    'bg-lumina-radiant',
    'dashboard-stats-grid',
    'shadow-lumina',
    'text-color-foreground',
    'text-color-foreground-muted',
    'text-lumina-coral',
    'text-lumina-primary',
    'text-lumina-secondary',
  ],
};

/** Classes that stay, and why. */
const KEEP: Record<string, string> = {
  dark: "the dark theme's variables, set on <html> by the theme script",
  light: 'the light theme, the same way',
  'dashboard-main': "the shell's frame (stage 4)",
  'dashboard-content':
    "the shell's content area, clear of the tab bar (stage 4)",
  'sr-only':
    'visually hidden text; Tailwind 3 compatible (tailwind-3-compat test)',
  'aspect-square': 'Tailwind 3 compatible (tailwind-3-compat test)',
  'delay-150': "the button's loading delay; Tailwind 3 compatible",
  'focus-visible':
    'the focus ring for anything not built on the new primitives',
  'text-primary-foreground': 'the skip link in app/layout.tsx',
};

/**
 * Primitives built in stage 3 that only the design-system page shows yet,
 * by the stage expected to use them first. Struck off when a screen does.
 */
const AWAITING_FIRST_USE: Record<string, Stage | '5a' | '5e'> = {
  'components/ui/collapsible.tsx': '5e',
  'components/ui/command.tsx': '5g',
  'components/ui/popover.tsx': '5c',
  'components/ui/radio-group.tsx': '5a',
  'components/ui/toast.tsx': '5c',
  'components/ui/toggle-group.tsx': '5c',
  'components/ui/tooltip.tsx': '5c',
};

/** Every class the stylesheets define: `@utility` names and top-level rules. */
function definedClasses(): Set<string> {
  const found = new Set<string>();
  for (const file of STYLESHEETS) {
    const root = postcss.parse(read(file));
    root.walkAtRules('utility', at => {
      found.add(at.params.trim());
    });
    root.walkRules(rule => {
      if (
        rule.parent?.type === 'atrule' &&
        (rule.parent as postcss.AtRule).name === 'utility'
      )
        return;
      for (const selector of rule.selectors) {
        const lead = selector.trim().match(/^\.([a-z][a-z0-9-]*)/);
        if (lead) found.add(lead[1]);
      }
    });
  }
  return found;
}

const listed = new Map<string, string>([
  ...Object.entries(REFRESH).flatMap(([stage, classes]) =>
    classes.map(cls => [cls, stage] as [string, string])
  ),
  ...Object.keys(KEEP).map(cls => [cls, 'keep'] as [string, string]),
]);

describe('the old stylesheets', () => {
  const defined = definedClasses();

  it('define no class without a verdict', () => {
    expect([...defined].filter(cls => !listed.has(cls)).sort()).toEqual([]);
  });

  it('still define every class with a verdict', () => {
    expect([...listed.keys()].filter(cls => !defined.has(cls)).sort()).toEqual(
      []
    );
  });

  it('define nothing that nothing uses', () => {
    const used = new Set([
      ...[...markupClasses().keys()].map(cls =>
        cls.split(':').pop()!.replace(/^!/, '')
      ),
      ...sourceTokens().flatMap(token => token.split(':')),
    ]);
    expect([...defined].filter(cls => !used.has(cls)).sort()).toEqual([]);
  });

  it('list each class once', () => {
    const all = [...Object.values(REFRESH).flat(), ...Object.keys(KEEP)];
    expect(all.filter((cls, i) => all.indexOf(cls) !== i)).toEqual([]);
  });
});

describe('the primitives', () => {
  const screens = sourceFiles(['app/**/*.tsx', 'components/**/*.tsx']).filter(
    file => !file.startsWith('app/design-system/')
  );
  const sources = screens.map(read);
  const usedByAScreen = (file: string) => {
    const name = file.replace(/^components\/ui\//, '').replace(/\.tsx?$/, '');
    const imported = new RegExp(`(?:ui|\\.)/${name}['"]`);
    return screens.some(
      (other, i) => other !== file && imported.test(sources[i])
    );
  };
  const primitives = sourceFiles(['components/ui/*.tsx']);

  it('are each used by a screen or another primitive, or awaiting their first one', () => {
    expect(
      primitives.filter(
        file => !usedByAScreen(file) && !(file in AWAITING_FIRST_USE)
      )
    ).toEqual([]);
  });

  it('are struck off the waiting list once a screen uses them', () => {
    expect(Object.keys(AWAITING_FIRST_USE).filter(usedByAScreen)).toEqual([]);
  });
});
