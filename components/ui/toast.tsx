'use client';

import { useState } from 'react';
import { toast } from 'sonner';

/** How long Undo is offered. */
const UNDO_WINDOW_MS = 6000;

/** With a second thing to read and decide on. */
const LONGER_MS = 10_000;

/** Something that follows from the change, and can be called off on its own. */
interface Consequence {
  /** "They'll be emailed the new time." */
  text: string;
  /** "Don't email" */
  stop: string;
  /** What to say once it is called off. */
  stopped: string;
  /** Resolves when it is really off, and false when it couldn't be. */
  onStop: () => Promise<boolean>;
}

interface UndoToastProps {
  message: string;
  then?: Consequence;
  duration: number;
  onUndo: () => void;
}

const action =
  'text-ink-strong hover:bg-surface-sunken focus-visible:outline-focus shrink-0 rounded-md px-2.5 py-1 font-semibold transition-colors duration-(--duration-fast) focus-visible:outline-2 pointer-coarse:min-h-11';

/**
 * The message, an Undo button, and a line that drains over the window so the
 * time left is visible. The line pauses while the pointer rests on the toast,
 * as Sonner's own timer does. Under reduced motion the line is not drawn.
 */
function UndoToast({ message, then, duration, onUndo }: UndoToastProps) {
  const [stopped, setStopped] = useState(false);
  return (
    <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-1">
      <p className="min-w-0 flex-1" role="status">
        {message}
        {then && (
          <span className="text-ink-muted block">
            {stopped ? then.stopped : then.text}
          </span>
        )}
      </p>
      <div className="-mr-2.5 ml-auto flex shrink-0">
        {then && !stopped && (
          <button
            type="button"
            className={action}
            onClick={async () => setStopped(await then.onStop())}
          >
            {then.stop}
          </button>
        )}
        <button type="button" onClick={onUndo} className={action}>
          Undo
        </button>
      </div>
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
  then?: Consequence;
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
  then,
  onUndo,
  duration = then ? LONGER_MS : UNDO_WINDOW_MS,
}: UndoOptions): string | number {
  let undone = false;

  return toast.custom(
    id => (
      <UndoToast
        message={message}
        then={then}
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
