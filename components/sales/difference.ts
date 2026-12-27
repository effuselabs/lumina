/** "$3.00 short", "$1.50 over", or "Exact". */
export function differenceLabel(
  difference: number,
  show: (cents: number) => string
): string {
  if (difference === 0) return 'Exact';
  return `${show(Math.abs(difference))} ${difference < 0 ? 'short' : 'over'}`;
}
