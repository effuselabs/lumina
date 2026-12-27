import {
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  test as base,
  expect,
} from '@playwright/test';

/**
 * Every spec's `test`, in place of Playwright's own (an ESLint rule holds
 * the e2e folder to it).
 *
 * The suite runs against `next dev`, which keeps a socket open to every page
 * and pushes each recompile down it as a hot update. When an update cannot be
 * applied in place, the page reloads itself: in the middle of a test, under a
 * click or a `goto`, which Playwright reports as "navigation interrupted by
 * another navigation" or as a form that forgot what was typed. CI logged
 * these as "Fast Refresh had to perform a full reload", and every run that
 * failed this way had them. A test is a person using the product, and nobody
 * using it is editing its source, so no page under test hears from that
 * socket.
 */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await prepare(context);
    await provide(context);
    expect(takeViolations(), 'broke the content policy').toEqual([]);
  },
});

export { expect };

/** Next's hot-reload socket, answered here and never by the dev server. */
const HOT_RELOAD_SOCKET = /\/_next\/webpack-hmr/;

/**
 * A second person in the same test (a client booking while the owner is
 * signed in), in place of `browser.newContext()`, which ESLint refuses in
 * the e2e folder: the fixture above covers only the context Playwright hands
 * the test.
 */
export async function newContext(
  browser: Browser,
  options?: BrowserContextOptions
): Promise<BrowserContext> {
  const context = await browser.newContext(options);
  await prepare(context);
  return context;
}

async function prepare(context: BrowserContext) {
  await withoutHotReload(context);
  await watchContentPolicy(context);
}

/**
 * What a page did that its content policy forbids (#70). The policy only
 * reports for now, so nothing looks broken when a page breaks it: every test
 * fails instead, and enforcing it later can't be a surprise. One worker runs
 * one test at a time, so one list serves every context in it.
 */
const violations = new Set<string>();

async function watchContentPolicy(context: BrowserContext) {
  await context.exposeBinding('reportViolation', (_source, found: string) => {
    violations.add(found);
  });
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', event => {
      const { reportViolation } = window as unknown as {
        reportViolation: (found: string) => void;
      };
      reportViolation(
        `${location.pathname}: ${event.effectiveDirective} refused ` +
          `${event.blockedURI} (${event.sourceFile}:${event.lineNumber}) ${event.sample}`
      );
    });
  });
}

/** What has been refused since this was last asked, and a clean slate. */
export function takeViolations(): string[] {
  const found = [...violations];
  violations.clear();
  return found;
}

async function withoutHotReload(context: BrowserContext) {
  // Accepted and left silent rather than refused: Next's error pages retry a
  // socket that fails, and reload once they give up.
  await context.routeWebSocket(HOT_RELOAD_SOCKET, () => {});
}
