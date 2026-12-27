import {
  BarChart3,
  Calendar,
  LayoutDashboard,
  type LucideIcon,
  Receipt,
  Scissors,
  Settings2,
  UserCheck,
  Users,
} from 'lucide-react';

/**
 * Where the dashboard goes, in one list for both of the shell's navigations:
 * the desktop header shows every entry, and the phone tab bar shows those
 * marked `tab`, with the rest under More.
 */
export interface NavigationItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** On the phone's tab bar; everything else is under More. */
  tab: boolean;
}

/**
 * Sales and Analytics show the salon's revenue, and Settings changes the
 * salon: owners' and managers' all.
 */
const MANAGING_ROLES = ['OWNER', 'MANAGER'];

/** The salon's revenue, which a shared front-desk device never shows (#163). */
const REVENUE = ['sales', 'analytics'];

export function navigationFor(
  businessSlug: string,
  role: string,
  shared = false
): NavigationItem[] {
  const base = `/dashboard/${businessSlug}`;
  const items: Array<NavigationItem & { roles?: string[] }> = [
    {
      id: 'overview',
      label: 'Overview',
      href: base,
      icon: LayoutDashboard,
      tab: true,
    },
    {
      id: 'appointments',
      label: 'Appointments',
      href: `${base}/appointments`,
      icon: Calendar,
      tab: true,
    },
    {
      id: 'sales',
      label: 'Sales',
      href: `${base}/sales`,
      icon: Receipt,
      tab: false,
      roles: MANAGING_ROLES,
    },
    {
      id: 'clients',
      label: 'Clients',
      href: `${base}/clients`,
      icon: Users,
      tab: true,
    },
    {
      id: 'services',
      label: 'Services',
      href: `${base}/services`,
      icon: Scissors,
      tab: false,
    },
    {
      id: 'staff',
      label: 'Staff',
      href: `${base}/staff`,
      icon: UserCheck,
      tab: false,
    },
    {
      id: 'analytics',
      label: 'Analytics',
      href: `${base}/analytics`,
      icon: BarChart3,
      tab: false,
      roles: MANAGING_ROLES,
    },
    {
      id: 'settings',
      label: 'Settings',
      href: `${base}/settings`,
      icon: Settings2,
      tab: false,
      roles: MANAGING_ROLES,
    },
  ];
  return items
    .filter(item => !item.roles || item.roles.includes(role))
    .filter(item => !shared || !REVENUE.includes(item.id))
    .map(({ roles: _roles, ...item }) => item);
}

/**
 * Whether `pathname` is in this entry's section: the overview only at its
 * own address, every other entry at its address and anything beneath it
 * (the calendar is part of Appointments).
 */
export function isCurrent(
  item: NavigationItem,
  pathname: string,
  overviewHref: string
): boolean {
  const path = pathname.replace(/\/$/, '');
  if (item.href === overviewHref) return path === item.href;
  return path === item.href || path.startsWith(`${item.href}/`);
}
