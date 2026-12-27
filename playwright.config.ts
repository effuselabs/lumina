import { defineConfig, devices } from '@playwright/test';
import { E2E_CRON_SECRET } from './e2e/support/cron';
import { E2E_OUTBOX_DIR } from './e2e/support/outbox';

const VISUAL_SPECS = /visual\.spec\.ts$/;

/**
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './e2e',

  /* Run tests in files in parallel */
  fullyParallel: true,

  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,

  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,

  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : 2,

  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  // `list` puts one line per test, with its time, in the CI log: without it a
  // job that runs out of time leaves no trace of which test was running.
  reporter: [
    ['list'],
    ['html'],
    ['json', { outputFile: 'playwright-report/results.json' }],
    ['junit', { outputFile: 'playwright-report/results.xml' }],
  ],

  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',

    /* Take screenshot on failure */
    screenshot: 'only-on-failure',

    /* Record video on failure */
    video: 'retain-on-failure',

    /*
     * The browser runs in a third zone, different from both the server's and
     * the salon's.
     *
     * Three distinct zones is the whole point. The availability bug was
     * invisible for months because CI ran in UTC and the seeded salon is in
     * America/Los_Angeles, so every naive `setHours` and `getDay` agreed with
     * itself. Any two of the three matching hides a class of this bug, so:
     * salon in Los Angeles (prisma/seed.ts), server in Halifax (webServer.env
     * below), browser in Sydney — and Sydney is across the date line from both,
     * which is where day-shifting errors show up rather than hour-shifting ones.
     */
    timezoneId: 'Australia/Sydney',
  },

  /*
   * Two projects, not seven.
   *
   * This previously ran every spec against Chromium, Firefox, WebKit, Mobile
   * Chrome, Mobile Safari, Edge and Chrome — seven multiples of a suite that
   * has never once completed. Edge and Chrome are also branded channels that
   * must be installed separately, so they fail outright on a clean CI runner.
   *
   * Chromium is the workhorse. Mobile Safari is kept because clients book on
   * phones and iOS Safari is where layout and date-input behaviour actually
   * diverges. The rest come back one at a time, once the suite is green and
   * fast — see docs/environments.md.
   */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: VISUAL_SPECS,
    },
    {
      name: 'Mobile Safari',
      use: { ...devices['iPhone 12'] },
      testIgnore: VISUAL_SPECS,
    },
    /*
     * Screenshots, compared pixel for pixel against committed baselines
     * (docs/visual-tests.md). Run on their own — `npm run test:visual` — and
     * only inside the pinned Playwright image, because fonts and the browser
     * build change pixels. Baselines have no platform suffix for that reason:
     * there is one platform they are valid on.
     */
    {
      name: 'visual',
      use: { ...devices['Desktop Chrome'] },
      testMatch: VISUAL_SPECS,
      snapshotPathTemplate:
        '{testDir}/__screenshots__/{testFileName}/{arg}{ext}',
    },
  ],

  /* Run your local dev server before starting the tests */
  webServer: {
    // CI serves a production build (`npm run start`): the dev server draws its
    // own indicator over the page, and compiles routes on demand.
    command: process.env.E2E_SERVER_COMMAND ?? 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120 * 1000,
    env: {
      /*
       * The server half of the gate, and the half that actually matters.
       *
       * `timezoneId` above only moves the browser. Every naive date conversion
       * this suite is meant to catch happens in Node — in the availability
       * calculator, in the confirmation email — so a browser-only zone would
       * report green while the server bug survived untouched. Halifax because
       * it is an hour off Eastern and observes DST, so an offset hardcoded
       * anywhere shows up here as a wrong answer rather than a lucky one.
       */
      TZ: 'America/Halifax',

      /*
       * Every email the app sends lands in a directory the specs read
       * (e2e/support/outbox.ts), never in Resend. A real inbox would make the
       * suite flaky for reasons unrelated to the product, and a run must never
       * email anyone. Deliberately set here rather than in CI, so a local run
       * cannot send real email either.
       */
      EMAIL_TRANSPORT: 'outbox',

      /*
       * The seeded database already has accounts, so registration is closed
       * by default (lib/auth/signup-policy.ts). sign-up-loop.spec.ts creates a
       * fresh owner, as a salon would on a deployment that is open to them.
       * The visual job sets it to 'false': its sign-up baseline is the page a
       * closed instance shows.
       */
      ALLOW_PUBLIC_SIGNUP: process.env.ALLOW_PUBLIC_SIGNUP ?? 'true',
      EMAIL_OUTBOX_DIR: E2E_OUTBOX_DIR,
      // So reminders.spec.ts can say when they go, rather than wait.
      CRON_SECRET: E2E_CRON_SECRET,
    },
  },

  /* Global setup and teardown */
  globalSetup: require.resolve('./e2e/global-setup'),
  globalTeardown: require.resolve('./e2e/global-teardown'),

  /* Test timeout */
  timeout: 30 * 1000,

  /* Expect timeout */
  expect: {
    timeout: 5 * 1000,
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
    },
  },

  /* Output directory for test results */
  outputDir: 'test-results/',
});
