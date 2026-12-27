'use client';

import { usePathname } from 'next/navigation';
import {
  ReactNode,
  Suspense,
  lazy,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { DEFAULT_THEME, THEME_STORAGE_KEY } from '@/lib/theme/initial-theme';
import { ThemeProvider } from './theme-provider';

interface ProvidersProps {
  children: ReactNode;
}

/**
 * The theme a page opens in is lib/theme/initial-theme.ts: dark by default
 * (P3), the person's own pick remembered per device under `lumina-theme`,
 * and /book following the client's phone. The inline
 * script in app/layout.tsx applies it before the first paint; this keeps it.
 */
/**
 * Toasts only ever answer something the person did, so the toaster (Sonner,
 * about 9 KB) loads just after the page is interactive rather than with it:
 * every page's first load is lighter, /book's most of all (#218). React's
 * own `lazy`, because next/dynamic's loader is another 1 KB on every page.
 */
const Toaster = lazy(() =>
  import('./ui/toaster').then(module => ({ default: module.Toaster }))
);

const DARK_QUERY = '(prefers-color-scheme: dark)';

function subscribeToSystemTheme(onChange: () => void) {
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** The device's own light or dark setting, live. */
function useSystemTheme(): 'light' | 'dark' {
  return useSyncExternalStore(
    subscribeToSystemTheme,
    () => (window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light'),
    () => 'light'
  );
}

export function Providers({ children }: ProvidersProps) {
  const pathname = usePathname();
  const systemTheme = useSystemTheme();
  // In the browser only: the server has nothing to say in one.
  const [toasts, setToasts] = useState(false);
  useEffect(() => setToasts(true), []);
  // /book is the salon's page on its client's phone, so it follows the
  // phone, not this device's pick.
  const forcedTheme =
    pathname === '/book' || pathname?.startsWith('/book/')
      ? systemTheme
      : undefined;
  return (
    <ThemeProvider
      defaultTheme={DEFAULT_THEME}
      storageKey={THEME_STORAGE_KEY}
      forcedTheme={forcedTheme}
    >
      {children}
      {toasts && (
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      )}
    </ThemeProvider>
  );
}
