import { cn } from '@/lib/utils';
import { ReactNode } from 'react';

interface GridProps {
  children: ReactNode;
  variant?:
    | 'cards'
    | 'cards-compact'
    | 'cards-dense'
    | 'cards-large'
    | 'dashboard-stats'
    | 'auto-fit'
    | 'auto-fill'
    | 'list';
  columns?: 1 | 2 | 3 | 4 | 5 | 6;
  gap?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  debug?: boolean;
}

/**
 * Grid Component
 *
 * A flexible grid container that provides consistent responsive behavior
 * across the Lumina design system.
 *
 * Features:
 * - Multiple predefined variants for different use cases
 * - Responsive behavior with consistent breakpoints
 * - Flexible gap control
 * - Debug mode for development
 * - Auto-fit and auto-fill patterns
 *
 * @example
 * <Grid variant="cards" gap="lg">
 *   <Card>Content 1</Card>
 *   <Card>Content 2</Card>
 *   <Card>Content 3</Card>
 * </Grid>
 *
 * @example
 * <Grid columns={3} gap="md">
 *   <div>Item 1</div>
 *   <div>Item 2</div>
 *   <div>Item 3</div>
 * </Grid>
 */
/*
 * Whole class names, never built from parts: Tailwind finds classes by
 * reading the source, so a gap class built from its size worked only through
 * hand-written `.gap-*` rules that no scan could tie to it. They looked
 * unused, the design audit (#212) cut them, and the home page's cards lost
 * their gaps.
 */
const GAPS = {
  xs: 'gap-2',
  sm: 'gap-3',
  md: 'gap-4',
  lg: 'gap-6',
  xl: 'gap-8',
  '2xl': 'gap-12',
} as const;

const COLUMNS = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
  6: 'grid-cols-6',
} as const;

const COL_SPANS = {
  1: 'col-span-1',
  2: 'col-span-2',
  3: 'col-span-3',
  4: 'col-span-4',
  5: 'col-span-5',
  6: 'col-span-6',
  full: 'col-span-full',
} as const;

const ROW_SPANS = {
  1: 'row-span-1',
  2: 'row-span-2',
  3: 'row-span-3',
  4: 'row-span-4',
  full: 'row-span-full',
} as const;

export function Grid({
  children,
  variant,
  columns,
  gap = 'md',
  className,
  debug = false,
}: GridProps) {
  // Determine the grid class based on variant or columns
  const getGridClass = () => {
    if (variant) {
      switch (variant) {
        case 'cards':
          return 'grid-cards';
        case 'cards-compact':
          return 'grid-cards-compact';
        case 'cards-dense':
          return 'grid-cards-dense';
        case 'cards-large':
          return 'grid-cards-large';
        case 'dashboard-stats':
          return 'grid-dashboard-stats';
        case 'auto-fit':
          return 'grid-auto-fit';
        case 'auto-fill':
          return 'grid-auto-fill';
        case 'list':
          return 'grid-list';
        default:
          return 'grid-cards';
      }
    }

    if (columns) {
      return COLUMNS[columns];
    }

    return 'grid-cards'; // Default fallback
  };

  const gridClass = getGridClass();
  const gapClass = GAPS[gap];

  return (
    <div
      className={cn(
        'grid-container',
        gridClass,
        gapClass,
        debug && 'grid-debug',
        className
      )}
    >
      {children}
    </div>
  );
}

interface GridItemProps {
  children: ReactNode;
  colSpan?: 1 | 2 | 3 | 4 | 5 | 6 | 'full';
  rowSpan?: 1 | 2 | 3 | 4 | 'full';
  className?: string;
}

/**
 * GridItem Component
 *
 * A wrapper for grid items that provides spanning utilities.
 *
 * @example
 * <Grid variant="cards">
 *   <GridItem colSpan={2}>
 *     <Card>Wide card</Card>
 *   </GridItem>
 *   <GridItem>
 *     <Card>Normal card</Card>
 *   </GridItem>
 * </Grid>
 */
function GridItem({ children, colSpan, rowSpan, className }: GridItemProps) {
  const spanClasses = cn(
    colSpan && COL_SPANS[colSpan],
    rowSpan && ROW_SPANS[rowSpan],
    className
  );

  return <div className={spanClasses}>{children}</div>;
}

// Export both components
export { GridItem };
