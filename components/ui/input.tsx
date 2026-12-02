import { cn } from '@/lib/utils';
import { type VariantProps, cva } from 'class-variance-authority';
import * as React from 'react';
import { fieldBase, fieldTone } from './field-styles';

const inputVariants = cva(
  [
    ...fieldBase,
    'file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink-strong',
  ],
  {
    variants: {
      variant: fieldTone,
      size: {
        sm: 'h-8 px-2.5 py-1.5 text-xs',
        default: 'h-10 px-3 py-2 text-sm',
        lg: 'h-12 px-4 py-3 text-base',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

interface InputProps
  extends
    Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'>,
    VariantProps<typeof inputVariants> {
  error?: boolean;
  success?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      type = 'text',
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
      <input
        type={type}
        className={cn(
          inputVariants({ variant: computedVariant, size, className })
        )}
        ref={ref}
        disabled={disabled}
        aria-disabled={disabled}
        // Never derived from the placeholder: an aria-label overrides a
        // visible <label>, so screen readers announced "Enter your email
        // address" where the form said "Email Address" (#63). A placeholder
        // is an example, not a name — every input needs a real label, which
        // __tests__/accessibility/input-labels.test.ts enforces.
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid || error}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
