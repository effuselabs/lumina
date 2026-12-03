'use client';

import { FirstLight } from '@/components/brand/first-light';
import { Button } from '@/components/ui/button';
import { useThemeSwitcher } from '@/hooks/use-theme-switcher';
import { motion } from '@/lib/design/tokens';
import { Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

/*
 * The parts of the design-system page that answer a press. Everything else
 * on the page renders on the server.
 */

export function ThemeToggle() {
  const { isDark, isTransitioning, toggleTheme } = useThemeSwitcher();
  const label = `Switch to ${isDark ? 'light' : 'dark'} theme`;
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      disabled={isTransitioning}
      aria-label={label}
      title={label}
    >
      {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </Button>
  );
}

const MARK_SIZES = [16, 24, 44, 96] as const;

/**
 * The mark at the sizes it is drawn, and the sign-in sunrise played again on
 * request at the largest (motion.sunrise).
 */
export function MarkSizes() {
  const [run, setRun] = useState(0);
  return (
    <div className="space-y-6">
      <ul className="flex flex-wrap items-end gap-x-10 gap-y-6">
        {MARK_SIZES.map(size => (
          <li key={size} className="flex flex-col items-center gap-3">
            {size === 96 ? (
              <FirstLight key={run} size={size} rising={run > 0} />
            ) : (
              <FirstLight size={size} />
            )}
            <span className="text-ink-muted text-xs tabular-nums">
              {size} px
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button variant="outline" size="sm" onClick={() => setRun(n => n + 1)}>
          Play the sunrise
        </Button>
        <p className="text-ink-muted text-sm">
          {motion.sunrise.withinMs} ms, once, on sign-in only. Under reduced
          motion the mark is simply there.
        </p>
      </div>
    </div>
  );
}

const SPRINGS = [
  {
    key: 'snappy',
    ease: 'ease-snappy',
    use: 'Presses releasing, panels arriving, calendar snaps.',
  },
  {
    key: 'smooth',
    ease: 'ease-smooth',
    use: 'Sheets, and the booked slot becoming the summary bar.',
  },
  {
    key: 'bounce',
    ease: 'ease-bounce',
    use: 'A calendar drop. Small elements only.',
  },
] as const;

/** The three springs side by side, each moving the same distance. */
export function SpringRace() {
  const [there, setThere] = useState(false);
  return (
    <div className="space-y-5">
      <ul className="space-y-5">
        {SPRINGS.map(({ key, ease, use }) => {
          const spring = motion.spring[key];
          return (
            <li key={key} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <p className="text-ink-strong text-sm font-semibold capitalize">
                  {key}
                </p>
                <p className="text-ink-muted text-xs tabular-nums">
                  stiffness {spring.stiffness}, damping {spring.damping},{' '}
                  {spring.durationMs} ms
                </p>
              </div>
              <div className="bg-surface-sunken border-line relative h-4 rounded-full border">
                <div
                  className={`${ease} h-full w-[calc(100%-0.875rem)] transition-transform motion-reduce:transition-none ${there ? 'translate-x-full' : 'translate-x-0'}`}
                  style={{ transitionDuration: `${spring.durationMs}ms` }}
                >
                  <span className="bg-ink-strong block size-3.5 rounded-full" />
                </div>
              </div>
              <p className="text-ink-soft text-sm">{use}</p>
            </li>
          );
        })}
      </ul>
      <Button variant="outline" size="sm" onClick={() => setThere(t => !t)}>
        {there ? 'Send them back' : 'Play'}
      </Button>
    </div>
  );
}

const SAVING_MS = 1200;

/** The primary button through a save: loading, then the check. */
export function SaveButton() {
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const save = () => {
    setState('loading');
    timer.current = window.setTimeout(() => setState('done'), SAVING_MS);
  };

  return (
    <Button
      loading={state === 'loading'}
      success={state === 'done'}
      onClick={save}
    >
      Save changes
    </Button>
  );
}
