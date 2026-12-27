import { requestDevice } from '@/lib/device/device-cookies';
import { redirect } from 'next/navigation';
import { requireBusinessAccess } from '@/lib/auth';
import {
  analyticsReport,
  parseAnalyticsRange,
} from '@/lib/services/analytics-report';
import { AnalyticsDashboard } from './analytics-dashboard';

interface AnalyticsDashboardPageProps {
  params: Promise<{ businessSlug: string }>;
  searchParams: Promise<{ range?: string | string[] }>;
}

export const metadata = { title: 'Analytics' };

/**
 * Analytics & Reports: revenue, appointments, services and staff over a
 * chosen range, read on the server in the salon's timezone
 * (`lib/services/analytics-report.ts`).
 */
export default async function AnalyticsDashboardPage(
  props: AnalyticsDashboardPageProps
) {
  const [params, searchParams] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  // Analytics is for owners and managers; anyone else goes back to the
  // dashboard. This used to sit inside a try whose catch swallowed the
  // redirect and sent staff to /onboarding instead.
  const {
    user,
    business,
    role: userRole,
  } = await requireBusinessAccess(params.businessSlug, ['OWNER', 'MANAGER']);
  // The salon's revenue never shows on a shared front-desk device (#163).
  if ((await requestDevice()).shared) {
    redirect(`/dashboard/${params.businessSlug}`);
  }

  const range = parseAnalyticsRange(searchParams.range);
  const report = await analyticsReport(business.id, business.timezone, range);

  return (
    <AnalyticsDashboard
      businessName={business.name}
      currency={business.currency}
      report={report}
      userRole={userRole}
      userName={user.name || 'User'}
      businessSlug={params.businessSlug}
    />
  );
}
