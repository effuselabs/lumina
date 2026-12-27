import { type ReactNode } from 'react';

/** What a field needs so a screen reader reads its error along with it. */
export function errorProps(id: string, error: string | undefined) {
  return {
    error: Boolean(error),
    'aria-describedby': error ? `${id}-error` : undefined,
  };
}

export function FieldError({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  if (!children) return null;
  return (
    <p id={`${id}-error`} className="text-ink-error text-sm">
      {children}
    </p>
  );
}

/** After a refused submit, go to the first field that needs changing. */
export function focusFirstError(
  form: HTMLFormElement,
  errors: Record<string, unknown>
) {
  for (const field of Array.from(form.elements)) {
    if (field instanceof HTMLInputElement && errors[field.name]) {
      field.focus();
      return;
    }
  }
}
