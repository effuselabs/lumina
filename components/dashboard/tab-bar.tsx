'use client';

import { clsx } from 'clsx';
import { Ellipsis, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { shellFocusInset } from './dashboard-header';
import { type NavigationItem, isCurrent } from './navigation';

const loadMoreSheet = () => import('./more-sheet');
const MoreSheet = lazy(() =>
  loadMoreSheet().then(m => ({ default: m.MoreSheet }))
);

interface TabBarProps {
  items: NavigationItem[];
  overviewHref: string;
  pathname: string;
}

const tabClass = clsx(
  'text-ink aria-[current=page]:text-ink-strong flex h-14 w-full flex-col items-center justify-center gap-0.5 text-xs font-medium',
  shellFocusInset
);

/** The icon, on a pill when its tab is the current one. */
function TabIcon({
  icon: Icon,
  current,
}: {
  icon: LucideIcon;
  current: boolean;
}) {
  return (
    <span
      className={clsx(
        'flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-(--duration-fast)',
        current && 'bg-ink-strong/10'
      )}
    >
      <Icon className="h-5 w-5" aria-hidden="true" />
    </span>
  );
}

/**
 * The phone's navigation, below 1024px: the three places a front desk goes
 * most, and More for the rest, in a bottom sheet. It is the one Glass surface
 * at this width (docs/visual-language.md, "Materials"), clear of the home
 * indicator by the safe-area inset.
 */
export function TabBar({ items, overviewHref, pathname }: TabBarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [moreWanted, setMoreWanted] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const tabs = items.filter(item => item.tab);
  const more = items.filter(item => !item.tab);
  const inMore = more.some(item => isCurrent(item, pathname, overviewHref));

  // Leaving for another page closes the sheet behind you.
  useEffect(() => setMoreOpen(false), [pathname]);

  // Fetch the sheet once the page is idle, so More opens at once.
  useEffect(() => {
    if (!('requestIdleCallback' in window)) return;
    const id = window.requestIdleCallback(() => void loadMoreSheet());
    return () => window.cancelIdleCallback(id);
  }, []);

  return (
    <nav
      aria-label="Main"
      data-tab-bar
      className="material-glass fixed inset-x-0 bottom-0 z-30 border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {tabs.map(item => {
          const current = isCurrent(item, pathname, overviewHref);
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                aria-current={current ? 'page' : undefined}
                className={tabClass}
              >
                <TabIcon icon={item.icon} current={current} />
                {item.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            ref={moreButton}
            type="button"
            className={tabClass}
            aria-current={inMore ? 'page' : undefined}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            onClick={() => {
              setMoreWanted(true);
              setMoreOpen(true);
            }}
          >
            <TabIcon icon={Ellipsis} current={inMore} />
            More
          </button>
          {moreWanted && (
            <Suspense fallback={null}>
              <MoreSheet
                open={moreOpen}
                onOpenChange={setMoreOpen}
                items={more}
                overviewHref={overviewHref}
                pathname={pathname}
                returnFocusTo={moreButton}
              />
            </Suspense>
          )}
        </li>
      </ul>
    </nav>
  );
}
