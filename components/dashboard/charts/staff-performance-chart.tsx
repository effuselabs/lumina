'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { StaffFigure } from '@/lib/services/analytics-report';
import { Users } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { neutral, status } from '@/lib/design/tokens';

interface StaffPerformanceChartProps {
  /** Highest revenue first. */
  staff: StaffFigure[];
  money: (value: number) => string;
}

/**
 * Revenue by staff member. The bars run sideways, so the layout is
 * "vertical" in Recharts' terms: with "horizontal" and a numeric X axis the
 * chart drew nothing on an axis of $0 to $7 (#123).
 */
export function StaffPerformanceChart({
  staff,
  money,
}: StaffPerformanceChartProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="text-ink-gold h-5 w-5" />
          Staff
        </CardTitle>
        <CardDescription>
          Payments less refunds attributed to each stylist, and their completed
          appointments
        </CardDescription>
      </CardHeader>
      <CardContent>
        {staff.length === 0 ? (
          <p className="text-ink-soft text-sm">
            No staff revenue or completed appointments in this range.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <ResponsiveContainer
                width="100%"
                height={Math.max(160, staff.length * 44)}
              >
                <BarChart
                  data={staff}
                  layout="vertical"
                  margin={{ top: 0, right: 30, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={neutral[200]} />
                  <XAxis
                    type="number"
                    stroke={neutral[500]}
                    fontSize={12}
                    tickFormatter={money}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    stroke={neutral[500]}
                    fontSize={12}
                    width={110}
                  />
                  <Tooltip
                    formatter={value => [money(Number(value)), 'Revenue']}
                  />
                  <Bar
                    dataKey="revenue"
                    fill={status.success}
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="w-full self-start text-sm">
              <thead>
                <tr className="text-ink-soft text-left">
                  <th className="pb-2 font-medium">Stylist</th>
                  <th className="pb-2 text-right font-medium">Revenue</th>
                  <th className="pb-2 text-right font-medium">Completed</th>
                </tr>
              </thead>
              <tbody>
                {staff.map(member => (
                  <tr key={member.staffId} className="border-line border-t">
                    <td className="text-ink py-2">{member.name}</td>
                    <td className="text-ink-strong py-2 text-right">
                      {money(member.revenue)}
                    </td>
                    <td className="text-ink-strong py-2 text-right">
                      {member.completed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
