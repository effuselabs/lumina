import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';
import { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick?: () => void;
    href?: string;
    variant?: 'primary' | 'outline' | 'ghost';
  };
  className?: string;
  children?: ReactNode;
}

/**
 * EmptyState Component
 *
 * Consistent empty state displays with optional call-to-action.
 * Provides contextual messaging and guidance for users when no data is available.
 *
 * @example
 * <EmptyState
 *   icon={Calendar}
 *   title="No appointments scheduled"
 *   description="Your schedule is clear for today"
 *   action={{
 *     label: 'Add Appointment',
 *     onClick: handleAddAppointment,
 *     variant: 'primary'
 *   }}
 * />
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  children,
}: EmptyStateProps) {
  return (
    <div className={cn('py-12 text-center', className)}>
      {/* Icon */}
      {Icon && (
        <Icon
          className="mx-auto mb-4 h-12 w-12"
          style={{ color: 'rgba(128, 130, 133, 0.4)' }}
        />
      )}

      {/* Content */}
      <div className="mb-6 space-y-2">
        <h3 className="text-foreground text-lg font-medium">{title}</h3>
        {description && <p className="text-ink-muted text-sm">{description}</p>}
      </div>

      {/* Action */}
      {action && (
        <div className="flex justify-center">
          {action.href ? (
            <Button asChild variant={action.variant || 'primary'}>
              <a href={action.href}>{action.label}</a>
            </Button>
          ) : (
            <Button
              onClick={action.onClick}
              variant={action.variant || 'primary'}
            >
              {action.label}
            </Button>
          )}
        </div>
      )}

      {/* Additional Content */}
      {children}
    </div>
  );
}
