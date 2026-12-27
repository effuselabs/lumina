'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { RevenuePoint } from '@/lib/services/analytics-report';
import { DollarSign } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { neutral, status } from '@/lib/design/tokens';

interface RevenueChartProps {
  /** Labelled on the salon's calendar by the server. */
  data: RevenuePoint[];
  bucket: 'day' | 'week';
  total: number;
  note: string;
  money: (value: number) => string;
}

export function RevenueChart({
  data,
  bucket,
  total,
  note,
  money,
}: RevenueChartProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="text-ink-gold h-5 w-5" />
              Revenue
            </CardTitle>
            <CardDescription>
              Sales less refunds, before tax, by{' '}
              {bucket === 'day' ? 'day' : 'week'}
            </CardDescription>
          </div>
          <div className="text-right">
            <div className="text-ink-strong text-2xl font-bold">
              {money(total)}
            </div>
            <div className="text-ink-soft text-sm">{note}</div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={320}>
          <AreaChart
            data={data}
            margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor={status.success}
                  stopOpacity={0.3}
                />
                <stop offset="95%" stopColor={status.success} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={neutral[200]} />
            <XAxis dataKey="label" stroke={neutral[500]} fontSize={12} />
            <YAxis
              stroke={neutral[500]}
              fontSize={12}
              tickFormatter={money}
              allowDecimals={false}
            />
            <Tooltip
              formatter={value => [money(Number(value)), 'Revenue']}
              labelFormatter={label =>
                bucket === 'week' ? `Week of ${label}` : String(label)
              }
            />
            <Area
              type="linear"
              dataKey="amount"
              stroke={status.success}
              strokeWidth={3}
              fill="url(#revenueGradient)"
              name="Revenue"
            />
          </AreaChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
