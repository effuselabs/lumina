import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect } from './test';

/**
 * axe over what is open now, the open component included, once it has
 * finished fading in. axe measures contrast against whatever opacity an
 * overlay has reached: the palette, and later the invitation dialog, failed
 * it now and then on a slow runner, part way through their entrance.
 */
export async function expectNoViolations(page: Page, include: string) {
  await page
    .locator(include)
    .first()
    .evaluate(element =>
      Promise.all(
        element
          .getAnimations({ subtree: true })
          // Fades only: axe's contrast is what opacity spoils, and the
          // undo toast's countdown line runs for the whole undo window.
          .filter(animation =>
            animation instanceof CSSTransition
              ? animation.transitionProperty === 'opacity'
              : animation.effect instanceof KeyframeEffect &&
                animation.effect
                  .getKeyframes()
                  .some(frame => 'opacity' in frame)
          )
          .map(animation => animation.finished)
      )
    );
  const { violations } = await new AxeBuilder({ page })
    .include(include)
    .analyze();
  expect(
    violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(', ')}`)
  ).toEqual([]);
}
