'use client';

import { toast } from 'sonner';

/** How long Undo is offered. */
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
  /** Put it back. Called at most once. */
  onUndo: () => void;
  duration?: number;
}

/**
 * Show a change as done, with a few seconds to take it back, in place of
 * "Are you sure?". Save the change first: Undo reverses it. Nothing may wait
 * for the message to go away, because it stays for as long as a pointer
 * rests on it and never goes if the page is closed.
 */
function toastUndo({
  message,
  onUndo,
  duration = UNDO_WINDOW_MS,
}: UndoOptions): string | number {
  let undone = false;

  return toast.custom(
    id => (
      <UndoToast
        message={message}
        duration={duration}
        onUndo={() => {
          if (undone) return;
          undone = true;
          onUndo();
          toast.dismiss(id);
        }}
      />
    ),
    {
      duration,
      unstyled: true,
    }
  );
}

export { toast, toastUndo };
