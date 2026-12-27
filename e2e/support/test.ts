import {
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Request,
  test as base,
  expect,
} from '@playwright/test';

/**
 * Every spec's `test`, in place of Playwright's own (an ESLint rule holds
 * the e2e folder to it).
 *
 * On a developer's machine the suite runs against `next dev`, which keeps a
 * socket open to every page and pushes each recompile down it as a hot
 * update. When an update cannot be applied in place, the page reloads
 * itself: in the middle of a test, under a click or a `goto`, which
 * Playwright reports as "navigation interrupted by another navigation" or as
 * a form that forgot what was typed. A test is a person using the product,
 * and nobody using it is editing its source, so no page under test hears
 * from that socket. CI runs the production build, which has none.
 */
export const test = base.extend({
  context: async ({ context }, provide, testInfo) => {
    happened.length = 0;
    await prepare(context);
    await provide(context);
    if (testInfo.status !== testInfo.expectedStatus) {
      console.log(['What the pages did:', ...happened].join('\n  '));
    }
    expect(takeViolations(), 'broke the content policy').toEqual([]);
  },
});

export { expect };

/** Next's development socket: hot updates, and what React says for debugging. */
const HOT_RELOAD_SOCKET = /\/_next\/hmr/;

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
  // Every browser is someone else, somewhere else. From one address the
  // suite books more than the limit on one visitor allows.
  await context.setExtraHTTPHeaders({ 'x-real-ip': randomAddress() });
  noteWhatHappens(context);
  await withoutHotReload(context);
  await watchContentPolicy(context);
}

const randomAddress = () =>
  `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join('.')}`;

/**
 * What the pages did, printed under a test that fails: a page that loaded
 * again, a save that never reached the server and a message that came and
 * went all look the same from the assertion that missed them.
 */
const happened: string[] = [];

function noteWhatHappens(context: BrowserContext) {
  const started = Date.now();
  const note = (what: string) =>
    happened.push(`${((Date.now() - started) / 1000).toFixed(1)}s ${what}`);
  const where = (request: Request) =>
    `${request.method()} ${new URL(request.url()).pathname}`;
  // A page load, a refresh of its data, or something being saved.
  const matters = (request: Request) =>
    request.isNavigationRequest() ||
    request.method() !== 'GET' ||
    request.url().includes('_rsc=');

  context.on('request', request => {
    if (matters(request)) note(`asked ${where(request)}`);
  });
  context.on('response', response => {
    if (matters(response.request()) || response.status() >= 400) {
      note(`got ${response.status()} for ${where(response.request())}`);
    }
  });
  context.on('requestfailed', request =>
    note(`lost ${where(request)}: ${request.failure()?.errorText}`)
  );
  context.on('page', page => {
    page.on('load', () => note(`loaded ${new URL(page.url()).pathname}`));
    page.on('pageerror', error => note(`threw ${error.message}`));
    page.on('console', message => {
      if (message.type() === 'error') note(`logged ${message.text()}`);
    });
  });
}

/**
 * What a page did that its content policy forbids (#70). What it
 * refuses often leaves nothing to see, so every test fails on it instead. One
 * worker runs one test at a time, so one list serves every context in it.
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
  // Only the hot updates are dropped, and they are the text messages. React's
  // debugging data comes down the same socket as binary, and since Next 16 a
  // page waits for it before it responds to anything.
  await context.routeWebSocket(HOT_RELOAD_SOCKET, page => {
    page.connectToServer().onMessage(message => {
      if (typeof message !== 'string') page.send(message);
    });
  });
}
