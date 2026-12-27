/**
 * What every text field shares: the input, the textarea and the select
 * trigger (stage 3, #156). Solid material, a line that strengthens on hover,
 * and on focus the ring colour with its halo, gold on the dashboard and ink on
 * /book. Only the border and the halo transition.
 */
export const fieldBase = [
  'flex w-full rounded-md border bg-surface text-sm font-normal text-ink-strong',
  'placeholder:text-ink-muted',
  'transition-[border-color,box-shadow] duration-(--duration-fast) ease-snappy motion-reduce:transition-none',
  'focus-visible:outline-hidden focus-visible:ring-4',
  'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:opacity-60',
  'contrast-more:border-2',
];

/** The border and focus for each state a field can be in. */
export const fieldTone = {
  default:
    'border-line-control hover:border-ink-muted focus-visible:border-focus focus-visible:ring-focus-halo',
  error:
    'border-line-error hover:border-ink-error focus-visible:border-ink-error focus-visible:ring-tint-error',
  success:
    'border-line-success hover:border-ink-success focus-visible:border-ink-success focus-visible:ring-tint-success',
} as const;
