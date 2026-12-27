'use client';

import { FirstLight } from '@/components/brand/first-light';
import { NotificationBell } from '@/components/notifications/notification-bell';
import { useThemeSwitcher } from '@/hooks/use-theme-switcher';
// Not `cn`: tailwind-merge is 8 KB, on every dashboard page (#152).
import { clsx } from 'clsx';
import { LogOut, Moon, Search, Sun } from 'lucide-react';
import { signOut } from 'next-auth/react';
import Link from 'next/link';
import { useContext } from 'react';
import { type NavigationItem, isCurrent } from './navigation';
import { SeveralSalonsContext } from './salons-context';

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-focus focus-visible:ring-4 focus-visible:ring-focus-halo';

/** The ring and halo every control in the shell shows on keyboard focus. */
export const shellFocus = `${focusRing} focus-visible:outline-offset-2`;

/** The same, drawn inside a control that fills its bar's height. */
export const shellFocusInset = `${focusRing} focus-visible:outline-offset-[-2px]`;

interface DashboardHeaderProps {
  businessName: string;
  userName: string;
  items: NavigationItem[];
  overviewHref: string;
  pathname: string;
  /** Opens the ⌘K palette; the button is there for touch screens. */
  onSearch?: () => void;
}

/**
 * The app's header. From 1024px it is Glass and carries the navigation;
 * below that it is Solid, since the tab bar is the one Glass surface a phone
 * gets (docs/visual-language.md, "Materials"), and the navigation moves to
 * the tab bar. Text on it is `ink` or stronger, never muted.
 */
export function DashboardHeader({
  businessName,
  userName,
  items,
  overviewHref,
  pathname,
  onSearch,
}: DashboardHeaderProps) {
  const severalSalons = useContext(SeveralSalonsContext);
  return (
    <header
      data-glass="desktop"
      className="material-glass sticky top-0 z-30 border-b"
    >
      <div className="flex h-14 items-center gap-4 px-4 sm:px-6">
        <Link
          href={overviewHref}
          className={clsx(
            'flex min-w-0 items-center gap-2.5 rounded-md pointer-coarse:min-h-11',
            shellFocus
          )}
        >
          <FirstLight size={22} />
          <span className="text-ink-strong truncate text-sm font-semibold lg:max-w-[12rem]">
            {businessName}
          </span>
        </Link>
        {severalSalons && (
          <Link
            href="/dashboard"
            className={clsx(iconButton, '-ml-2 px-2 text-sm font-medium')}
          >
            Switch<span className="sr-only"> salon</span>
          </Link>
        )}

        <nav aria-label="Main" className="ml-2 hidden h-full lg:block">
          <ul className="flex h-full items-stretch">
            {items.map(item => {
              const current = isCurrent(item, pathname, overviewHref);
              return (
                <li key={item.id} className="flex">
                  <Link
                    href={item.href}
                    aria-current={current ? 'page' : undefined}
                    className={clsx(
                      'text-ink hover:text-ink-strong aria-[current=page]:text-ink-strong relative flex items-center px-2.5 text-sm font-medium transition-colors duration-(--duration-fast)',
                      shellFocusInset
                    )}
                  >
                    {item.label}
                    {current && (
                      <span
                        aria-hidden="true"
                        className="bg-ink-strong absolute inset-x-2.5 -bottom-px h-0.5 rounded-full"
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <span className="text-ink mr-2 hidden text-sm xl:inline">
            {userName}
          </span>
          {onSearch && (
            <button
              type="button"
              className={clsx(iconButton, 'px-2.5 text-sm font-medium')}
              onClick={onSearch}
              aria-keyshortcuts="Meta+K Control+K"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only xl:not-sr-only">Search</span>
            </button>
          )}
          <NotificationBell className={iconButton} />
          <ThemeToggle />
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}

const iconButton = clsx(
  'text-ink hover:bg-surface-raised hover:text-ink-strong inline-flex h-10 items-center justify-center gap-2 rounded-lg transition-colors duration-(--duration-fast)',
  shellFocus
);

/** Light/dark toggle. Until it is used, the theme follows the OS. */
function ThemeToggle() {
  const { isDark, isTransitioning, toggleTheme } = useThemeSwitcher();
  const label = `Switch to ${isDark ? 'light' : 'dark'} theme`;
  return (
    <button
      type="button"
      className={clsx(iconButton, 'w-10')}
      onClick={toggleTheme}
      disabled={isTransitioning}
      aria-label={label}
      title={label}
    >
      {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

/**
 * Ends the session. The handler existed and nothing rendered it, so there was
 * no way to sign out of a shared salon device (#136). Icon-only until there
 * is room for the word; the accessible name is the same everywhere.
 */
function SignOutButton() {
  return (
    <button
      type="button"
      className={clsx(iconButton, 'px-2.5 text-sm font-medium')}
      onClick={() => signOut({ callbackUrl: '/auth/signin' })}
    >
      <LogOut className="h-5 w-5" aria-hidden="true" />
      <span className="sr-only xl:not-sr-only">Sign out</span>
    </button>
  );
}
