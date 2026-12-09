'use client';

import { SettingsRequestError } from '@/lib/settings/settings-client';
import { type ReactNode, useCallback, useId, useRef, useState } from 'react';

/**
 * One part of Settings: a hairline above, a heading, a line on what it is
 * for, and the controls. Always in the form's column on a wide screen.
 */
export function Section({
  title,
  description,
  children,
  aside,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Beside the heading: a section's own status. */
  aside?: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="border-line min-w-0 border-t pt-6 lg:col-start-1"
    >
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <h2 id={id} className="text-ink-strong text-lg font-semibold">
            {title}
          </h2>
          {description && (
            <p className="text-ink-soft mt-1 max-w-prose text-sm">
              {description}
            </p>
          )}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  | { kind: 'failed'; message: string; day?: string };

/**
 * Runs a save and says how it went. A later save supersedes an earlier one's
 * answer, so a quick run of changes ends on the last one's result.
 */
export function useSave() {
  const [state, setState] = useState<SaveState>({ kind: 'idle' });
  const latest = useRef(0);

  const run = useCallback(async (work: () => Promise<void>) => {
    const turn = ++latest.current;
    setState({ kind: 'saving' });
    try {
      await work();
      if (turn === latest.current) setState({ kind: 'saved' });
      return true;
    } catch (error) {
      if (turn === latest.current) {
        setState({
          kind: 'failed',
          message:
            error instanceof SettingsRequestError
              ? error.userMessage
              : 'That didn’t save. Try again.',
          day: error instanceof SettingsRequestError ? error.day : undefined,
        });
      }
      return false;
    }
  }, []);

  return { state, run };
}

/** "Saving…", "Saved", or what went wrong, read out as it changes. */
export function SaveStatus({ state }: { state: SaveState }) {
  return (
    <p
      role="status"
      className={`max-w-[55%] text-right text-sm ${
        state.kind === 'failed' ? 'text-ink-error' : 'text-ink-muted'
      }`}
    >
      {state.kind === 'saving' && 'Saving…'}
      {state.kind === 'saved' && 'Saved'}
      {state.kind === 'failed' && state.message}
    </p>
  );
}
