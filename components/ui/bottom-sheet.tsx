'use client';

import { cn } from '@/lib/utils';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as React from 'react';
import { returnFocus } from './return-focus';
import { type DragSample, releaseVelocity, shouldClose } from './sheet-release';

/**
 * A sheet that rises from the bottom edge: the phone's way to show a form or
 * a choice without leaving the page. It is a Radix dialog underneath, so
 * focus is trapped, Escape and the scrim close it, and the title is
 * announced. It is Solid, like the forms it carries, and the handle can be
 * dragged down to close it.
 */
const BottomSheet = DialogPrimitive.Root;

const BottomSheetTrigger = DialogPrimitive.Trigger;

const BottomSheetClose = DialogPrimitive.Close;

/** Follows the pointer downward and decides on release; never upward. */
function useDragToClose(onClose: () => void) {
  const sheet = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<{ startY: number; samples: DragSample[] } | null>(
    null
  );

  const settle = (offset: number) => {
    const node = sheet.current;
    if (!node) return;
    node.style.transition = '';
    node.style.transform = offset ? `translateY(${offset}px)` : '';
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      startY: event.clientY,
      samples: [{ y: 0, t: event.timeStamp }],
    };
    if (sheet.current) sheet.current.style.transition = 'none';
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    const node = sheet.current;
    if (!current || !node) return;
    const y = Math.max(0, event.clientY - current.startY);
    current.samples.push({ y, t: event.timeStamp });
    node.style.transform = `translateY(${y}px)`;
  };

  const onPointerEnd = () => {
    const current = drag.current;
    const node = sheet.current;
    drag.current = null;
    if (!current || !node) return;
    const offset = current.samples.at(-1)?.y ?? 0;
    if (
      shouldClose(offset, node.offsetHeight, releaseVelocity(current.samples))
    ) {
      // Leave it where the finger let go: the exit animation takes it on.
      onClose();
      return;
    }
    settle(0);
  };

  return {
    sheet,
    handle: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    },
  };
}

interface BottomSheetContentProps extends React.ComponentPropsWithoutRef<
  typeof DialogPrimitive.Content
> {
  /** Called when the handle is dragged or flicked closed. */
  onDragClose: () => void;
  /**
   * From 1024px, stand along the right edge at full height instead, so what
   * the sheet is about (the calendar, say) stays in view beside it.
   */
  dock?: 'right';
  /** Kept in view below the scrolling content: the sheet's main action. */
  footer?: React.ReactNode;
}

const BottomSheetContent = React.forwardRef<
  HTMLDivElement,
  BottomSheetContentProps
>(
  (
    { className, children, onDragClose, dock, footer, ...props },
    forwardedRef
  ) => {
    const { sheet, handle } = useDragToClose(onDragClose);
    const ref = React.useCallback(
      (node: HTMLDivElement | null) => {
        sheet.current = node;
        if (typeof forwardedRef === 'function') forwardedRef(node);
        else if (forwardedRef) forwardedRef.current = node;
      },
      [sheet, forwardedRef]
    );

    return (
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/50 duration-(--duration-base)" />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            'bg-surface text-ink-strong border-line data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom ease-smooth motion-reduce:data-[state=closed]:slide-out-to-bottom-0 motion-reduce:data-[state=open]:slide-in-from-bottom-0 motion-reduce:data-[state=open]:fade-in-0 motion-reduce:data-[state=closed]:fade-out-0 fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-2xl border-t pb-[max(1.5rem,env(safe-area-inset-bottom))] transition-transform duration-(--duration-slow) sm:border-x',
            dock === 'right' &&
              // Full height along the right edge, 28rem wide; the corners and
              // the side borders stay as they are.
              'lg:data-[state=open]:slide-in-from-right lg:data-[state=closed]:slide-out-to-right lg:data-[state=open]:slide-in-from-bottom-0 lg:data-[state=closed]:slide-out-to-bottom-0 lg:top-0 lg:left-auto lg:max-h-none lg:max-w-md lg:pt-4',
            className
          )}
          {...props}
          {...returnFocus(props)}
        >
          <div
            className={cn(
              'flex shrink-0 cursor-grab touch-none justify-center pt-3 pb-2 active:cursor-grabbing',
              dock === 'right' && 'lg:hidden'
            )}
            aria-hidden="true"
            data-sheet-handle
            {...handle}
          >
            <span className="bg-line-strong h-1.5 w-10 rounded-full" />
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-6">
            {children}
          </div>
          {footer}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    );
  }
);
BottomSheetContent.displayName = 'BottomSheetContent';

const BottomSheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('mb-4 space-y-1', className)} {...props} />
);

const BottomSheetTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-ink-strong text-lg font-semibold', className)}
    {...props}
  />
));
BottomSheetTitle.displayName = DialogPrimitive.Title.displayName;

const BottomSheetDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-ink-muted text-sm', className)}
    {...props}
  />
));
BottomSheetDescription.displayName = DialogPrimitive.Description.displayName;

export {
  BottomSheet,
  BottomSheetClose,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetHeader,
  BottomSheetTitle,
  BottomSheetTrigger,
};
