'use client';

import { toast } from 'sonner';

/** How long an undoable change waits before it is kept. */
const UNDO_WINDOW_MS = 6000;

interface UndoToastProps {
  message: string;
  duration: number;
  onUndo: () => void;
}

/**
 * The message, an Undo button, and a line that drains over the window so the
 * time left is visible. The line pauses while the pointer rests on the toast,
 * as Sonner's own timer does. Under reduced motion the line is not drawn.
 */
function UndoToast({ message, duration, onUndo }: UndoToastProps) {
  return (
    <div className="flex w-full items-center gap-3">
      <p className="min-w-0 flex-1" role="status">
        {message}
      </p>
      <button
        type="button"
        onClick={onUndo}
        className="text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus shrink-0 rounded-md px-2.5 py-1 font-semibold transition-colors duration-(--duration-fast) focus-visible:outline-2"
      >
        Undo
      </button>
      <span
        aria-hidden="true"
        className="bg-ink-faint animate-drain absolute inset-x-0 bottom-0 h-0.5 origin-left group-hover:[animation-play-state:paused] motion-reduce:hidden"
        style={{ animationDuration: `${duration}ms` }}
      />
    </div>
  );
}

interface UndoOptions {
  /** What just happened, in the past tense: "Appointment cancelled". */
  message: string;
  /** Put it back. Called at most once, and never after onKeep. */
  onUndo: () => void;
  /**
   * Make it permanent, once the window passes or the toast is swiped away.
   * Leave it out when the change was already saved and Undo reverses it.
   */
  onKeep?: () => void;
  duration?: number;
}

/**
 * Show a change as done, with a few seconds to take it back: the optimistic
 * save the visual language asks for in place of "Are you sure?".
 */
function toastUndo({
  message,
  onUndo,
  onKeep,
  duration = UNDO_WINDOW_MS,
}: UndoOptions): string | number {
  let settled = false;
  const settle = (undo: boolean) => {
    if (settled) return;
    settled = true;
    if (undo) onUndo();
    else onKeep?.();
  };

  return toast.custom(
    id => (
      <UndoToast
        message={message}
        duration={duration}
        onUndo={() => {
          settle(true);
          toast.dismiss(id);
        }}
      />
    ),
    {
      duration,
      unstyled: true,
      onAutoClose: () => settle(false),
      onDismiss: () => settle(false),
    }
  );
}

export { toast, toastUndo };
