// eslint-disable-next-line @typescript-eslint/no-require-imports
const { withSentryConfig } = require('@sentry/nextjs');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // ESLint runs as part of `next build`. It previously did not:
  // ignoreDuringBuilds was set to true, which meant lint failures could never
  // block anything. See the RATCHET note in .eslintrc.json for why several
  // rules are currently "warn" rather than "error".
  //
  // `dirs` is the whole repository. Next's default is only app/, components/,
  // lib/, pages/ and src/, so hooks/, prisma/, the tests and root files such
  // as middleware.ts were never linted and a rule could read zero while code
  // outside those folders broke it (#56). Generated output is excluded by
  // ignorePatterns in .eslintrc.json.
  eslint: {
    dirs: ['.'],
  },

  // `next dev` only: keep every route it has compiled. By default it throws
  // away any route idle for a minute once five others are newer, then
  // compiles it again on the next request. The end-to-end suite runs against
  // the dev server (the email outbox refuses a production build) and visits
  // every route once per browser, so the second browser found most of them
  // thrown away: each recompile cost seconds inside a test's own timeout, and
  // was pushed to every open page as a hot update, which reloaded some of them
  // mid-test. That was most of what turned main red in December 2026.
  onDemandEntries: {
    maxInactiveAge: 24 * 60 * 60 * 1000,
    pagesBufferLength: 1000,
  },

  // Experimental features
  experimental: {
    // Optimize package imports
    optimizePackageImports: ['lucide-react', '@radix-ui/react-icons'],
  },

  // External packages for server components.
  // isomorphic-dompurify pulls in jsdom, which reads asset files (e.g.
  // browser/default-stylesheet.css) relative to its own package at import
  // time. Bundling it rewrites those paths and the read fails during
  // `next build`, so it must stay external.
  serverExternalPackages: [
    '@prisma/client',
    'bcryptjs',
    'isomorphic-dompurify',
    'jsdom',
  ],

  // Performance optimizations
  compress: true,

  // SWC compiler optimizations
  compiler: {
    // Errors and warnings stay: this strips server code too, and stripping
    // them left production with no record of anything that failed.
    removeConsole:
      process.env.NODE_ENV === 'production'
        ? { exclude: ['error', 'warn'] }
        : false,
    // Enable SWC minification for better performance
    styledComponents: false, // We're not using styled-components
  },

  // NOTE: `output: 'standalone'` was removed deliberately.
  //
  // It exists to produce a self-contained bundle for a Docker image, and this
  // project no longer has a Dockerfile — Railway builds with Nixpacks and
  // starts the app with `npm start`. Standalone output is incompatible with
  // `next start`; Next.js says so at boot:
  //
  //   ⚠ "next start" does not work with "output: standalone" configuration.
  //     Use "node .next/standalone/server.js" instead.
  //
  // Keeping both meant every deploy ran a server Next.js had explicitly
  // warned was misconfigured. Restore this only alongside a start command
  // that runs the standalone server.

  // The image optimizer is off, by choice rather than by necessity. It was
  // turned off on 14.x for GHSA-2xp9-vwfh-vxw4, an unauthenticated RCE when it
  // optimizes an AVIF, and 15.5.24 fixes that. It stays off because the
  // trade is poor: it serves two small images (a testimonial avatar and the
  // business logo on the public booking page) through a public endpoint
  // (middleware excludes /_next/image) that fetches remote URLs on request
  // and writes the results to disk: four of the 23 advisories against 14.2.35.
  // And with it on, a logo hosted anywhere but an allowed domain renders as
  // a broken image, because the optimizer refuses the URL. Turn it on when a
  // page is heavy enough with images to measure the difference.
  images: {
    unoptimized: true,
  },

  // Environment variables that should be available on the client
  env: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    // The browser reports to the same Sentry project as the server, from one
    // variable (#100). A DSN is public by design: it only accepts events.
    NEXT_PUBLIC_SENTRY_DSN: process.env.SENTRY_DSN || '',
    NEXT_PUBLIC_SENTRY_ENVIRONMENT:
      process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || '',
  },

  // Security headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          // Browsers use https here for a year, even for a typed address or
          // an old http link. Ignored over plain http, so a self-hosted copy
          // on a local network is unaffected. Not includeSubDomains: a
          // self-hoster's other sites are theirs to decide.
          ...(process.env.NODE_ENV === 'production'
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=31536000',
                },
              ]
            : []),
          // The Content-Security-Policy is made per request, in middleware.ts.
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
    ];
  },

  // Redirects for SEO and user experience
  async redirects() {
    return [
      // Remove the dashboard redirect since the page exists at /dashboard
    ];
  },

  // Webpack configuration
  webpack: (config, { isServer, dev }) => {
    // Optimize bundle size
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
      };
    }

    // Production optimizations
    if (!dev) {
      // Enable tree shaking for CSS
      config.optimization = {
        ...config.optimization,
        usedExports: true,
        sideEffects: false,
      };

      // Optimize CSS extraction
      config.optimization.splitChunks = {
        ...config.optimization.splitChunks,
        cacheGroups: {
          ...config.optimization.splitChunks.cacheGroups,
          styles: {
            name: 'styles',
            type: 'css/mini-extract',
            chunks: 'all',
            enforce: true,
          },
        },
      };
    }

    return config;
  },
};

// Sentry's build plugin uploads source maps, so a reported stack trace names
// our files and lines rather than minified chunks. It needs an auth token;
// error reporting itself does not (instrumentation.ts), so without one the
// build is left alone.
module.exports =
  process.env.SENTRY_DSN && process.env.SENTRY_AUTH_TOKEN
    ? withSentryConfig(nextConfig, {
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        silent: true,
        widenClientFileUpload: true,
      })
    : nextConfig;
