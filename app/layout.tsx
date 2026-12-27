import { Providers } from '@/components/providers';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import './globals.css';
import { palette } from '@/lib/design/tokens';
import { fontVariables } from './fonts';
import { NONCE_HEADER } from '@/lib/security/content-policy';
import { initialThemeScript } from '@/lib/theme/initial-theme-script';

export const metadata: Metadata = {
  title: {
    default: 'Lumina: open-source booking software for salons and barbershops',
    template: '%s | Lumina',
  },
  description:
    'Online booking, a calendar with every stylist on it, and the front desk, for salons and barbershops. Open source and free to run yourself. In pre-release.',
  keywords: [
    'salon management',
    'barbershop software',
    'booking system',
    'client management',
    'open source',
  ],
  authors: [{ name: 'Effuse Labs' }],
  creator: 'Effuse Labs',
  publisher: 'Effuse Labs',
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  ),
  openGraph: {
    type: 'website',
    locale: 'en_CA',
    url: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
    title: 'Lumina: open-source booking software for salons and barbershops',
    description:
      'Online booking, a calendar with every stylist on it, and the front desk, for salons and barbershops. Open source and free to run yourself. In pre-release.',
    siteName: 'Lumina',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Lumina: open-source booking software for salons and barbershops',
    description:
      'Online booking, a calendar with every stylist on it, and the front desk, for salons and barbershops. Open source and free to run yourself. In pre-release.',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Reading it draws every page per request, which a nonce needs: one drawn at
  // build would carry scripts with none, and the policy would refuse them.
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={fontVariables}
      // The page glides to a link within it (app/booking-mobile.css); going to
      // another page still starts at its top at once.
      data-scroll-behavior="smooth"
    >
      <head>
        {/* The theme, set before the first paint so dark pages never
            flash light: lib/theme/initial-theme.ts. Browsers hide a nonce
            once they have read it, so React would call it a mismatch. */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: initialThemeScript }}
        />
        <meta name="theme-color" content={palette.dark.canvas} />
        <meta name="color-scheme" content="light dark" />
      </head>
      <body className="font-sans antialiased">
        {/* Each area's own <main id="main-content">, which leaves its header
            outside, so the next Tab after this is past the menu (#251). */}
        <a
          href="#main-content"
          className="focus:bg-primary focus:text-primary-foreground focus-visible:ring-ring sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:px-4 focus:py-2 focus:shadow-lg focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
        >
          Skip to main content
        </a>
        <Providers>
          <div id="root" className="min-h-screen">
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}
