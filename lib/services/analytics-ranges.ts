/**
 * The ranges the Analytics & Reports page offers. Kept apart from
 * `analytics-report.ts` so the page's range picker can import them without
 * bringing Prisma into the browser bundle.
 */
export const ANALYTICS_RANGES = {
  '7d': { days: 7, bucketDays: 1, label: '7 days' },
  '30d': { days: 30, bucketDays: 1, label: '30 days' },
  '12w': { days: 84, bucketDays: 7, label: '12 weeks' },
} as const;

export type AnalyticsRange = keyof typeof ANALYTICS_RANGES;
