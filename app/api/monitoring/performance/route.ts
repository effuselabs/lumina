import { authorizePlatformAdmin } from '@/lib/auth/platform-admin';
import { appointmentPerformanceMonitor } from '@/lib/monitoring/appointment-performance-monitor';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const GetPerformanceStatsSchema = z.object({
  timeWindow: z.coerce.number().optional(), // milliseconds
});

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const params = GetPerformanceStatsSchema.parse({
      timeWindow: searchParams.get('timeWindow') ?? undefined,
    });

    // The report covers every salon on this deployment, so it isn't one
    // salon's to read.
    const access = await authorizePlatformAdmin();
    if (!access.ok) return access.response;

    // Get performance statistics
    const stats = appointmentPerformanceMonitor.generateReport(
      params.timeWindow
    );

    return NextResponse.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Performance stats API error:', error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid parameters', details: error.issues },
        { status: 400 }
      );
    }

    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/*
 * A PUT handler lived here. It validated a threshold payload, then returned
 * `{ success: true, message: 'Alert thresholds updated successfully' }` with
 * the one line that would have updated anything commented out, beneath two
 * TODOs — one for the update, one for the role check that would have decided
 * who may perform it. An endpoint that reports success for work it did not do
 * is worse than one that is missing, so it is missing.
 */
