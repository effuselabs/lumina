'use client';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type {
  AppointmentPoint,
  ServiceFigure,
} from '@/lib/services/analytics-report';
import { Calendar, Scissors } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { chart, neutral, status } from '@/lib/design/tokens';

interface AppointmentChartProps {
  /** Labelled on the salon's calendar by the server. */
  data: AppointmentPoint[];
  bucket: 'day' | 'week';
  services: ServiceFigure[];
  money: (value: number) => string;
}

export function AppointmentChart({
  data,
  bucket,
  services,
  money,
}: AppointmentChartProps) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="text-ink-gold h-5 w-5" />
            Appointments
          </CardTitle>
          <CardDescription>
            By {bucket === 'day' ? 'day' : 'week'} of the appointment, and how
            each turned out
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              data={data}
              margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={neutral[200]} />
              <XAxis dataKey="label" stroke={neutral[500]} fontSize={12} />
              <YAxis
                stroke={neutral[500]}
                fontSize={12}
                allowDecimals={false}
              />
              <Tooltip
                labelFormatter={label =>
                  bucket === 'week' ? `Week of ${label}` : String(label)
                }
              />
              <Legend />
              <Bar
                dataKey="completed"
                stackId="a"
                fill={status.success}
                name="Completed"
              />
              <Bar
                dataKey="upcoming"
                stackId="a"
                fill={chart.blue}
                name="Upcoming"
              />
              <Bar
                dataKey="noShow"
                stackId="a"
                fill={status.error}
                name="No-show"
              />
              <Bar
                dataKey="cancelled"
                stackId="a"
                fill={chart.amber}
                name="Cancelled"
              />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Scissors className="text-ink-gold h-5 w-5" />
            Most-booked services
          </CardTitle>
          <CardDescription>
            In completed appointments, with their value at the booked price
          </CardDescription>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <p className="text-ink-soft text-sm">
              No completed appointments in this range.
            </p>
          ) : (
            <ol className="space-y-3">
              {services.map(service => (
                <li
                  key={service.serviceId}
                  className="flex items-center justify-between gap-4"
                >
                  <span className="text-ink text-sm">{service.name}</span>
                  <span className="text-right">
                    <span className="text-ink-strong block text-sm font-medium">
                      {service.count}{' '}
                      {service.count === 1 ? 'booking' : 'bookings'}
                    </span>
                    <span className="text-ink-muted block text-xs">
                      {money(service.bookedValue)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
