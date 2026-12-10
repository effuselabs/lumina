'use client';

import { FirstLight } from '@/components/brand/first-light';
import {
  type IdleState,
  SIGN_OUT_AFTER_MS,
  idleState,
} from '@/lib/device/shared-device';
import { signOut } from 'next-auth/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** Shared by every tab on the device: activity in one keeps the others open. */
const LAST_ACTIVE_KEY = 'lumina-last-active';
/** Activity is written down at most this often. */
const WRITE_EVERY_MS = 5_000;
const ACTIVITY = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

function lastActiveElsewhere(): number {
  const stored = Number(window.localStorage.getItem(LAST_ACTIVE_KEY));
  return Number.isFinite(stored) ? stored : 0;
}

/**
 * The idle watch on a shared device (P6, #163). After 2 minutes with nobody
 * touching it, a Solid screen covers everything: the salon's logo and the
 * time, nothing of any client. One tap lifts it. After 30 minutes the
 * session ends, with the last minute counted down on the screen first.
 *
 * Privacy never depends on blur (iPadOS 17 doesn't draw it) or on the screen
 * staying on top: while it is up, everything else on the page is hidden
 * outright, sheets and menus included.
 */
export default function PrivacyGuard({ logo }: { logo: string | null }) {
  const lastActive = useRef(Date.now());
  const written = useRef(0);
  const [state, setState] = useState<IdleState>('open');
  const [now, setNow] = useState(() => Date.now());

  const coveredRef = useRef(false);
  const screen = useRef<HTMLDivElement>(null);

  const record = useCallback(() => {
    const at = Date.now();
    lastActive.current = at;
    if (at - written.current > WRITE_EVERY_MS) {
      written.current = at;
      window.localStorage.setItem(LAST_ACTIVE_KEY, String(at));
    }
  }, []);

  /** The page's own activity, which counts only while the page is showing. */
  const touch = useCallback(() => {
    if (!coveredRef.current) record();
  }, [record]);

  /**
   * Lifted by a whole tap on the screen (its click), not its first touch: the
   * screen stays under the finger until the tap ends, so the tap can't land
   * on whatever is underneath.
   */
  const lift = useCallback(() => {
    record();
    coveredRef.current = false;
    setState('open');
  }, [record]);

  useEffect(() => {
    record();
    for (const event of ACTIVITY) {
      window.addEventListener(event, touch, { passive: true, capture: true });
    }
    const tick = window.setInterval(() => {
      const at = Date.now();
      const idle = at - Math.max(lastActive.current, lastActiveElsewhere());
      setNow(at);
      setState(idleState(idle));
    }, 1_000);
    return () => {
      for (const event of ACTIVITY) {
        window.removeEventListener(event, touch, { capture: true });
      }
      window.clearInterval(tick);
    };
  }, [touch]);

  useEffect(() => {
    if (state === 'signed-out') {
      window.localStorage.removeItem(LAST_ACTIVE_KEY);
      void signOut({ callbackUrl: '/auth/signin' });
    }
  }, [state]);

  const covered = state !== 'open';
  coveredRef.current = covered;
  useEffect(() => {
    const root = document.documentElement;
    if (covered) {
      root.dataset.privacy = 'on';
      // Keys go to the screen, not to whatever had focus beneath it.
      screen.current?.focus();
    } else delete root.dataset.privacy;
    return () => {
      delete root.dataset.privacy;
    };
  }, [covered]);

  if (!covered) return null;

  const secondsLeft = Math.max(
    0,
    Math.ceil(
      (SIGN_OUT_AFTER_MS -
        (now - Math.max(lastActive.current, lastActiveElsewhere()))) /
        1000
    )
  );
  const time = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(now);

  return createPortal(
    <div
      ref={screen}
      data-privacy-screen
      role="dialog"
      aria-modal="true"
      aria-label="Privacy screen"
      tabIndex={-1}
      className="bg-canvas text-ink-strong fixed inset-0 flex cursor-pointer flex-col items-center justify-center p-8 outline-none select-none"
      // One-off sizes inline: the CSS budget is spent on what pages share.
      style={{ zIndex: 2147483647, gap: '2rem' }}
      onClick={lift}
      onKeyDown={event => {
        event.preventDefault();
        lift();
      }}
    >
      {/* Everything but this screen is hidden while it is up. Here, not in
          the stylesheet every page loads, since only shared devices need it. */}
      <style>{`html[data-privacy='on'] body > *:not([data-privacy-screen]) { visibility: hidden !important; }`}</style>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logo}
          alt=""
          className="bg-surface border-line rounded-2xl border object-contain p-2"
          style={{ width: '6rem', height: '6rem' }}
        />
      ) : (
        <FirstLight size={64} />
      )}
      <p
        className="font-display leading-none font-normal tabular-nums"
        style={{ fontSize: 'clamp(4rem, 14vw, 9rem)' }}
      >
        {time}
      </p>
      {state === 'warning' ? (
        <p role="alert" className="text-ink text-center text-lg">
          Signing out in {secondsLeft} seconds.
          <br />
          Tap anywhere to stay signed in.
        </p>
      ) : (
        <p className="text-ink-soft text-base">Tap anywhere to continue</p>
      )}
    </div>,
    document.body
  );
}
