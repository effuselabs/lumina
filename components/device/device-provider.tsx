'use client';

import type { DevicePreferences } from '@/lib/device/shared-device';
import { type ReactNode, Suspense, lazy, useEffect } from 'react';
import { DeviceContext } from './device-context';

/** Only a shared device downloads the idle watch and its privacy screen. */
const PrivacyGuard = lazy(() => import('./privacy-guard'));

/**
 * What this device is (P6, #163), read from its cookies on the server and
 * handed to every dashboard page: whether it is shared, and its glass and
 * motion. The `<html>` element carries the last two, so sheets and menus,
 * which render outside the page, follow them as well.
 */
export function DeviceProvider({
  preferences,
  logo,
  signedInAt,
  children,
}: {
  preferences: DevicePreferences;
  /** The salon's logo, for the privacy screen. */
  logo: string | null;
  /** When this session began, so an earlier one's idle time isn't its own. */
  signedInAt: number;
  children: ReactNode;
}) {
  const { shared, glass, reduceMotion } = preferences;

  useEffect(() => {
    const root = document.documentElement;
    if (glass) delete root.dataset.surfaces;
    else root.dataset.surfaces = 'solid';
    if (reduceMotion) root.dataset.motion = 'reduce';
    else delete root.dataset.motion;
  }, [glass, reduceMotion]);

  return (
    <DeviceContext.Provider value={preferences}>
      {children}
      {shared && (
        <Suspense fallback={null}>
          <PrivacyGuard logo={logo} signedInAt={signedInAt} />
        </Suspense>
      )}
    </DeviceContext.Provider>
  );
}
