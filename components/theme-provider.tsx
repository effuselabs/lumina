'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

type Theme = 'light' | 'dark' | 'system';
type ResolvedTheme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedTheme: ResolvedTheme;
  isTransitioning: boolean;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
  enableTransitions?: boolean;
  /**
   * Render this theme whatever the setting, without changing the setting.
   * For pages designed for one theme only.
   */
  forcedTheme?: ResolvedTheme;
}

export function ThemeProvider({
  children,
  defaultTheme = 'system',
  storageKey = 'lumina-theme',
  enableTransitions = true,
  forcedTheme,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(defaultTheme);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(
    // What the page opens in, so a control drawn on the server names the
    // right theme before its script runs.
    defaultTheme === 'dark' ? 'dark' : 'light'
  );
  const [mounted, setMounted] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Get system theme preference
  const getSystemTheme = (): ResolvedTheme => {
    if (typeof window === 'undefined') return 'light';
    return window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  };

  // Resolve theme based on current theme setting
  const resolveTheme = useCallback((currentTheme: Theme): ResolvedTheme => {
    if (currentTheme === 'system') {
      return getSystemTheme();
    }
    return currentTheme;
  }, []);

  // Apply theme to document with smooth transitions
  const applyTheme = useCallback(
    (requested: ResolvedTheme, withTransition = true) => {
      const resolvedTheme = forcedTheme ?? requested;
      const root = document.documentElement;

      // Start transition if enabled
      if (enableTransitions && withTransition && mounted) {
        setIsTransitioning(true);
        root.classList.add('theme-transitioning');
      }

      // Remove existing theme classes
      root.classList.remove('light', 'dark');
      root.removeAttribute('data-theme');

      // Apply new theme
      root.classList.add(resolvedTheme);
      root.setAttribute('data-theme', resolvedTheme);

      // Update color-scheme for better browser integration
      root.style.colorScheme = resolvedTheme;

      // Mobile browsers tint their chrome with theme-color: the canvas of
      // the theme just applied, read from the page's own --ui-canvas so this
      // file needs no copy of the palette (lib/design/tokens.ts).
      const metaThemeColor = document.querySelector('meta[name="theme-color"]');
      const canvas = getComputedStyle(root)
        .getPropertyValue('--ui-canvas')
        .trim();
      if (metaThemeColor && canvas) {
        metaThemeColor.setAttribute('content', canvas);
      }

      // End transition after animation duration
      if (enableTransitions && withTransition && mounted) {
        setTimeout(() => {
          setIsTransitioning(false);
          root.classList.remove('theme-transitioning');
        }, 200);
      }
    },
    [enableTransitions, mounted, forcedTheme]
  );

  // Set theme with persistence and validation
  const setTheme = (newTheme: Theme) => {
    // Validate theme value
    if (!['light', 'dark', 'system'].includes(newTheme)) {
      return;
    }

    setThemeState(newTheme);

    // Persist theme preference
    try {
      localStorage.setItem(storageKey, newTheme);
    } catch {
      // Silently handle storage error
    }

    const resolved = resolveTheme(newTheme);
    setResolvedTheme(resolved);
    applyTheme(resolved, true);
  };

  // The person's own pick, once the page has loaded.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(storageKey);
    } catch {
      // No storage here: the default stands.
    }
    const initial =
      saved === 'light' || saved === 'dark' || saved === 'system'
        ? saved
        : defaultTheme;
    const resolved = resolveTheme(initial);
    setThemeState(initial);
    setResolvedTheme(resolved);
    // No transition on the first load.
    applyTheme(resolved, false);
    setMounted(true);
  }, [defaultTheme, storageKey, applyTheme, resolveTheme]);

  // Entering or leaving a page with a forced theme re-applies the theme.
  useEffect(() => {
    if (mounted) applyTheme(resolvedTheme, false);
  }, [forcedTheme, mounted, resolvedTheme, applyTheme]);

  // Listen for system theme changes with improved handling
  useEffect(() => {
    if (!mounted) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const handleSystemThemeChange = (e: MediaQueryListEvent) => {
      if (theme === 'system') {
        const resolved = e.matches ? 'dark' : 'light';
        setResolvedTheme(resolved);
        applyTheme(resolved, true);
      }
    };

    // Set initial system theme if theme is 'system'
    if (theme === 'system') {
      const resolved = getSystemTheme();
      if (resolved !== resolvedTheme) {
        setResolvedTheme(resolved);
        applyTheme(resolved, false);
      }
    }

    mediaQuery.addEventListener('change', handleSystemThemeChange);
    return () =>
      mediaQuery.removeEventListener('change', handleSystemThemeChange);
  }, [theme, mounted, resolvedTheme, applyTheme]);

  // Handle visibility change to sync theme when tab becomes active
  useEffect(() => {
    if (!mounted) return;

    const handleVisibilityChange = () => {
      if (!document.hidden && theme === 'system') {
        const currentSystemTheme = getSystemTheme();
        if (currentSystemTheme !== resolvedTheme) {
          setResolvedTheme(currentSystemTheme);
          applyTheme(currentSystemTheme, false);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [mounted, theme, resolvedTheme, applyTheme]);

  const contextValue: ThemeContextValue = {
    theme,
    setTheme,
    resolvedTheme,
    isTransitioning,
  };

  /*
   * Children render as they are, from the first paint. They used to sit in a
   * hidden wrapper until this mounted, which kept every page blank until its
   * script ran and then threw the whole server-rendered tree away and mounted
   * it again (#215). The theme needs no wait: the inline script in
   * app/layout.tsx sets it before the first paint, and the state above starts
   * the same on the server and the client, so hydration matches.
   */
  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }

  return context;
}
