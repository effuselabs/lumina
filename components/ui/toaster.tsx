'use client';

import * as React from 'react';
import { Toaster as Sonner, toast } from 'sonner';

/** Every toast's own element, the undoable one included. */
const toastSurface =
  'group bg-surface-raised text-ink-strong border-line shadow-lit pointer-events-auto flex w-full items-center gap-3 overflow-hidden rounded-lg border p-4 text-sm sm:w-[356px]';

/** Once per page: the toaster mounts once, in the root providers. */
let caughtUp = false;

/**
 * Show what was toasted before the toaster arrived. It loads just after the
 * page (components/providers.tsx), and Sonner's Toaster hears only toasts
 * made after it mounts, so one made in that moment was lost, and an undo
 * toast that is never shown never keeps its change. Sonner still holds them;
 * making each again under its own id hands it to the Toaster, which has
 * subscribed by now (a child's effects run before its parent's).
 */
function useCatchUp() {
  React.useEffect(() => {
    if (caughtUp) return;
    caughtUp = true;
    for (const early of toast.getToasts()) {
      if ('dismiss' in early) continue;
      const { title, ...rest } = early;
      toast(title, rest);
    }
  }, []);
}

/** Above the phone's tab bar, where there is one (app/globals.css). */
const offset = { bottom: 'var(--toast-bottom)' };

/**
 * Where toasts appear. Sonner places, stacks and swipes them; the look is
 * ours, Lit like the menus and dialogs, with a status colour on the icon only.
 */
function Toaster(props: React.ComponentProps<typeof Sonner>) {
  useCatchUp();
  return (
    <Sonner
      position="bottom-center"
      gap={8}
      offset={offset}
      mobileOffset={offset}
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
