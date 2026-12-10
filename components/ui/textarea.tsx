import { cn } from '@/lib/utils';
import { type VariantProps, cva } from 'class-variance-authority';
import * as React from 'react';
import { fieldBase, fieldTone } from './field-styles';

const textareaVariants = cva([...fieldBase, 'resize-y disabled:resize-none'], {
  variants: {
    variant: fieldTone,
    size: {
      sm: 'min-h-[60px] px-2.5 py-1.5 text-xs',
      default: 'min-h-[80px] px-3 py-2 text-sm',
      lg: 'min-h-[120px] px-4 py-3 text-base',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

interface TextareaProps
  extends
    React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    VariantProps<typeof textareaVariants> {
  error?: boolean;
  success?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      variant,
      size,
      error,
      success,
      disabled,
      'aria-label': ariaLabel,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref
  ) => {
    // Determine variant based on state
    const computedVariant = error ? 'error' : success ? 'success' : variant;

    return (
      <textarea
        className={cn(
          textareaVariants({ variant: computedVariant, size, className })
        )}
        ref={ref}
        disabled={disabled}
        aria-disabled={disabled}
        // Never the placeholder: an aria-label overrides a visible <label>,
        // as it did for Input (#63). __tests__/accessibility/input-labels.test.ts
        // checks every Textarea has a real label.
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid || error}
        {...props}
      />
    );
  }
);
Textarea.displayName = 'Textarea';

export { Textarea };
