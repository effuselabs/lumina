import { clsx } from 'clsx';

const SIZES = {
  sm: 'size-4 border-2',
  default: 'size-5 border-2',
  lg: 'size-6 border-2',
  xl: 'size-8 border-3',
} as const;

/** Working, in the colour of the words around it. */
export function Spinner({
  size = 'default',
  'aria-label': label = 'Loading',
}: {
  size?: keyof typeof SIZES;
  'aria-label'?: string;
}) {
  // clsx, not cn: tailwind-merge is 8 KB, and /book ships this (#222).
  return (
    <div
      role="status"
      aria-label={label}
      className={clsx(
        'animate-lumina-spin motion-reduce:animate-lumina-pulse-subtle rounded-full border-solid border-current border-r-transparent',
        SIZES[size]
      )}
    />
  );
}
