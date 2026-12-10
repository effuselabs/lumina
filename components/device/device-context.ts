'use client';

import type { DevicePreferences } from '@/lib/device/shared-device';
import { createContext, useContext } from 'react';

/**
 * What this device is (P6, #163), as the dashboard's shell reads it. Apart
 * from the provider, which carries the idle watch and the cookie rules, so
 * the header and tab bar take only these few lines with them.
 */
export const DeviceContext = createContext<DevicePreferences>({
  shared: false,
  glass: true,
  reduceMotion: false,
});

/** The device's preferences: shared or not, and its glass and motion. */
export function useDevicePreferences(): DevicePreferences {
  return useContext(DeviceContext);
}
