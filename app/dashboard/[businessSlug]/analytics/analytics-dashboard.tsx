'use client';

import { AppointmentChart } from '@/components/dashboard/charts/appointment-chart';
import { RevenueChart } from '@/components/dashboard/charts/revenue-chart';
import { StaffPerformanceChart } from '@/components/dashboard/charts/staff-performance-chart';
import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import {
  ANALYTICS_RANGES,
  type AnalyticsRange,
} from '@/lib/services/analytics-ranges';
import type { AnalyticsReport } from '@/lib/services/analytics-report';
import { cn } from '@/lib/utils';
import { Ban, Calendar, TrendingUp, Users } from 'lucide-react';
import Link from 'next/link';
import type { ComponentType } from 'react';

interface AnalyticsDashboardProps {
  businessName: string;
  currency: string;
  report: AnalyticsReport;
  userRole: string;
  userName: string;
  businessSlug: string;
}

/**
 * Analytics & Reports. Every figure is computed on the server from the
 * salon's records, in the salon's timezone, and passed in
 * (`lib/services/analytics-report.ts`).
 */
export function AnalyticsDashboard({
  businessName,
  currency,
  report,
  userRole,
  userName,
  businessSlug,
}: AnalyticsDashboardProps) {
  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={userRole}
      userName={userName}
      businessName={businessName}
    >
      <AnalyticsContent
        businessSlug={businessSlug}
        currency={currency}
        report={report}
      />
    </DashboardLayout>
  );
}

function moneyFormatter(currency: string) {
  const format = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
  return (value: number) => format.format(value);
}

/** "+12% vs the previous 30 days", or why there is no comparison. */
function revenueChange(report: AnalyticsReport) {
  const { total, previous } = report.revenue;
  const days = ANALYTICS_RANGES[report.range].label;
  if (previous <= 0) return `Nothing to compare in the ${days} before`;
  const value = Math.round(((total - previous) / previous) * 100);
  return `${value > 0 ? '+' : ''}${value}% vs the previous ${days}`;
}

function percent(rate: number) {
  return `${Math.round(rate * 100)}%`;
}

function AnalyticsContent({
  businessSlug,
  currency,
  report,
}: {
  businessSlug: string;
  currency: string;
  report: AnalyticsReport;
}) {
  const money = moneyFormatter(currency);
  const { appointments, revenue, staff } = report;
  const topEarner = staff.find(member => member.revenue > 0);
  const allBookings = appointments.booked + appointments.cancelled;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageHeader
          title="Analytics & Reports"
          description={`Revenue, appointments, services and staff over ${report.rangeLabel}, on your salon's calendar.`}
        />
        <RangePicker businessSlug={businessSlug} current={report.range} />
      </div>

      <div className="dashboard-stats-grid">
        <Figure
          icon={TrendingUp}
          title="Revenue"
          value={money(revenue.total)}
          note={revenueChange(report)}
        />
        <Figure
          icon={Calendar}
          title="Appointments"
          value={appointments.booked.toLocaleString('en-US')}
          note={
            appointments.completionRate === null
              ? 'None finished yet'
              : `${percent(appointments.completionRate)} of finished ones completed`
          }
        />
        <Figure
          icon={Users}
          title="Top earner"
          value={topEarner?.name ?? 'No revenue yet'}
          note={
            topEarner
              ? `${money(topEarner.revenue)} revenue`
              : 'No payments attributed to staff'
          }
        />
        <Figure
          icon={Ban}
          title="Cancellations"
          value={appointments.cancelled.toLocaleString('en-US')}
          note={
            allBookings === 0
              ? 'No bookings in this range'
              : `${percent(appointments.cancelled / allBookings)} of bookings`
          }
        />
      </div>

      <RevenueChart
        data={revenue.series}
        bucket={report.bucket}
        total={revenue.total}
        note={revenueChange(report)}
        money={money}
      />

      <AppointmentChart
        data={appointments.series}
        bucket={report.bucket}
        services={report.services}
        money={money}
      />

      <StaffPerformanceChart staff={staff} money={money} />
    </div>
  );
}

function RangePicker({
  businessSlug,
  current,
}: {
  businessSlug: string;
  current: AnalyticsRange;
}) {
  return (
    <nav
      aria-label="Range"
      className="border-line bg-surface inline-flex rounded-md border p-1"
    >
      {(Object.keys(ANALYTICS_RANGES) as AnalyticsRange[]).map(range => (
        <Link
          key={range}
          href={`/dashboard/${businessSlug}/analytics?range=${range}`}
          aria-current={range === current ? 'page' : undefined}
          className={cn(
            'flex items-center rounded px-3 py-1.5 text-sm font-medium pointer-coarse:min-h-11',
            range === current
              ? 'bg-surface-strong text-ink-strong'
              : 'text-ink-soft hover:text-ink-strong'
          )}
        >
          {ANALYTICS_RANGES[range].label}
        </Link>
      ))}
    </nav>
  );
}

function Figure({
  icon: Icon,
  title,
  value,
  note,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  value: string;
  note: string;
}) {
  return (
    <Card className="border-line bg-surface border shadow-xs">
      <CardHeader className="pb-3">
        <CardTitle className="text-ink-strong flex items-center gap-2 text-sm font-medium">
          <Icon className="text-ink-gold h-4 w-4" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-ink-strong text-2xl font-bold">{value}</div>
        <div className="text-ink-soft mt-1 text-sm">{note}</div>
      </CardContent>
    </Card>
  );
}
