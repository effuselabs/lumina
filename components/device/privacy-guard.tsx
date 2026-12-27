'use client';

import { ClientOnly } from '@/components/ui/client-only';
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
/** How long to wait before trying to sign out again. */
const RETRY_EVERY_MS = 10_000;
const ACTIVITY = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * When this sign-in was last active, in any tab, before or after a reload.
 * What an earlier sign-in left behind doesn't count, or the next person would
 * be signed out as they arrived.
 */
function lastActiveAnywhere(signedInAt: number): number {
  const [session, at] = (window.localStorage.getItem(LAST_ACTIVE_KEY) ?? '')
    .split(':')
    .map(Number);
  return session >= signedInAt && at > 0 ? at : 0;
}

/**
 * Ends the session, and answers whether it has ended: asked of the server,
 * since next-auth's own `signOut` says nothing when it couldn't reach it.
 */
async function endSession(): Promise<boolean> {
  try {
    await signOut({ redirect: false });
    const answer = await fetch('/api/auth/session', { cache: 'no-store' });
    return answer.ok && !(await answer.json())?.user;
  } catch {
    return false;
  }
}

/**
 * The idle watch on a shared device (P6, #163). After 2 minutes with nobody
 * touching it, a Solid screen covers everything: the salon's logo and the
 * time, nothing of any client. One tap lifts it. After 30 minutes the
 * session ends, with the last minute counted down on the screen first. From
 * then on no tap lifts it: if the wifi is down it keeps trying, and a reload
 * comes back to the same screen (#258).
 *
 * Privacy never depends on blur (iPadOS 17 doesn't draw it) or on the screen
 * staying on top: while it is up, everything else on the page is hidden
 * outright, sheets and menus included.
 */
export default function PrivacyGuard(props: GuardProps) {
  // Only the browser knows when it was last touched.
  return (
    <ClientOnly>
      <Guard {...props} />
    </ClientOnly>
  );
}

interface GuardProps {
  logo: string | null;
  signedInAt: number;
}

function Guard({ logo, signedInAt }: GuardProps) {
  // Loading a page isn't touching it: a reload carries on from where it was.
  const [arrivedAt] = useState(
    () => lastActiveAnywhere(signedInAt) || Date.now()
  );
  const lastActive = useRef(arrivedAt);
  const written = useRef(0);
  const [state, setState] = useState<IdleState>(() =>
    idleState(Date.now() - arrivedAt)
  );
  const [unreachable, setUnreachable] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const coveredRef = useRef(false);
  const screen = useRef<HTMLDivElement>(null);

  const record = useCallback(() => {
    const at = Date.now();
    lastActive.current = at;
    if (at - written.current > WRITE_EVERY_MS) {
      written.current = at;
      window.localStorage.setItem(LAST_ACTIVE_KEY, `${signedInAt}:${at}`);
    }
  }, [signedInAt]);

  const idleNow = useCallback(
    () =>
      idleState(
        Date.now() -
          Math.max(lastActive.current, lastActiveAnywhere(signedInAt))
      ),
    [signedInAt]
  );

  /**
   * The page's own activity, which counts only while the page is showing. A
   * tablet that slept has missed its ticks, so the first touch checks too.
   */
  const touch = useCallback(() => {
    if (coveredRef.current) return;
    const due = idleNow();
    if (due === 'open') record();
    else setState(due);
  }, [idleNow, record]);

  /**
   * Lifted by a whole tap on the screen (its click), not its first touch: the
   * screen stays under the finger until the tap ends, so the tap can't land
   * on whatever is underneath.
   */
  const lift = useCallback(() => {
    if (idleNow() === 'signed-out') {
      setState('signed-out');
      return;
    }
    record();
    coveredRef.current = false;
    setState('open');
  }, [idleNow, record]);

  useEffect(() => {
    // The first page after signing in starts the count.
    if (!lastActiveAnywhere(signedInAt)) record();
    for (const event of ACTIVITY) {
      window.addEventListener(event, touch, { passive: true, capture: true });
    }
    const tick = window.setInterval(() => {
      setNow(Date.now());
      setState(idleNow());
    }, 1_000);
    return () => {
      for (const event of ACTIVITY) {
        window.removeEventListener(event, touch, { capture: true });
      }
      window.clearInterval(tick);
    };
  }, [idleNow, record, signedInAt, touch]);

  const signingOut = state === 'signed-out';
  useEffect(() => {
    if (!signingOut) return;
    let retry: number | undefined;
    let left = false;
    const attempt = async () => {
      const ended = await endSession();
      if (left) return;
      if (ended) {
        window.localStorage.removeItem(LAST_ACTIVE_KEY);
        window.location.replace('/auth/signin');
        return;
      }
      setUnreachable(true);
      retry = window.setTimeout(attempt, RETRY_EVERY_MS);
    };
    void attempt();
    return () => {
      left = true;
      window.clearTimeout(retry);
    };
  }, [signingOut]);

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
        (now - Math.max(lastActive.current, lastActiveAnywhere(signedInAt)))) /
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
      ) : signingOut ? (
        <p role="status" className="text-ink-soft text-center text-base">
          {unreachable
            ? 'Still signing out. Lumina can’t be reached, so it will keep trying.'
            : 'Signing out…'}
        </p>
      ) : (
        <p className="text-ink-soft text-base">Tap anywhere to continue</p>
      )}
    </div>,
    document.body
  );
}
