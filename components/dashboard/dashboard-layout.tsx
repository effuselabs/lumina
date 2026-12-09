'use client';

import { useDevicePreferences } from '@/components/device/device-context';
import { useOptionalDesk } from '@/components/desk/desk-context';
import { cn } from '@/lib/utils';
import { usePathname } from 'next/navigation';
import { DashboardHeader } from './dashboard-header';
import { navigationFor } from './navigation';
import { TabBar } from './tab-bar';

interface DashboardLayoutProps {
  children: React.ReactNode;
  businessSlug: string;
  userRole: string;
  userName: string;
  businessName: string;
  className?: string;
}

/**
 * The app's shell (#157): the header across the top, and below 1024px the
 * tab bar along the bottom. Content scrolls beneath both, which is what the
 * Glass on them is for, and keeps clear of the tab bar at the end of the
 * page.
 */
export function DashboardLayout({
  children,
  businessSlug,
  userRole,
  userName,
  businessName,
  className,
}: DashboardLayoutProps) {
  const pathname = usePathname();
  const desk = useOptionalDesk();
  const { shared } = useDevicePreferences();
  const items = navigationFor(businessSlug, userRole, shared);
  const overviewHref = `/dashboard/${businessSlug}`;

  return (
    <div className={cn('dashboard-main bg-canvas', className)}>
      <DashboardHeader
        businessName={businessName}
        userName={userName}
        items={items}
        overviewHref={overviewHref}
        pathname={pathname}
        onSearch={desk?.search}
      />
      {/* A div: the page's <main> is the root layout's, and one may not sit
          inside another. */}
      <div className="dashboard-content max-lg:pb-[calc(5.5rem+env(safe-area-inset-bottom))]">
        {children}
      </div>
      <TabBar items={items} overviewHref={overviewHref} pathname={pathname} />
    </div>
  );
}
