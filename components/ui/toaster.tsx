'use client';

import * as React from 'react';
import { Toaster as Sonner } from 'sonner';

/** Every toast's own element, the undoable one included. */
const toastSurface =
  'group bg-surface-raised text-ink-strong border-line shadow-lit pointer-events-auto flex w-full items-center gap-3 overflow-hidden rounded-lg border p-4 text-sm sm:w-[356px]';

/**
 * Where toasts appear. Sonner places, stacks and swipes them; the look is
 * ours, Lit like the menus and dialogs, with a status colour on the icon only.
 */
function Toaster(props: React.ComponentProps<typeof Sonner>) {
  return (
    <Sonner
      position="bottom-center"
      gap={8}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: toastSurface,
          title: 'font-medium',
          description: 'text-ink-muted',
          icon: 'shrink-0',
          success: '[&_[data-icon]]:text-ink-success',
          error: '[&_[data-icon]]:text-ink-error',
          warning: '[&_[data-icon]]:text-ink-warning',
          info: '[&_[data-icon]]:text-ink-info',
          actionButton:
            'text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus ml-auto shrink-0 rounded-md px-2.5 py-1 font-semibold focus-visible:outline-2',
          cancelButton:
            'text-ink-muted hover:text-ink-strong shrink-0 rounded-md px-2 py-1',
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
