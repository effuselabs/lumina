'use client';

import { useTheme } from '@/components/theme-provider';

/*
 * Light or dark for the home page, remembered like the app's own switch.
 * Its own few lines and icons rather than the dashboard header's, so the
 * two pages share no chunk and the dashboard's JavaScript budget is
 * untouched.
 */
export function ThemeSwitch() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  const label = `Switch to ${dark ? 'light' : 'dark'} theme`;
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={label}
      title={label}
      className="text-ink hover:bg-surface-raised hover:text-ink-strong focus-visible:outline-focus focus-visible:ring-focus-halo inline-flex size-10 items-center justify-center rounded-lg transition-colors duration-(--duration-fast) focus-visible:ring-4 focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </>
        ) : (
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
        )}
      </svg>
    </button>
  );
}
