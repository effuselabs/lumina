'use client';

import { maskEmail, maskName, maskPhone } from '@/lib/device/mask';
import { useDevicePreferences } from './device-context';

const same = (value: string) => value;

/**
 * How client details are shown here: in full, or on a shared device (#163)
 * as "Amber M.", "•••• 4567" and "a•••@gmail.com".
 */
export function usePrivacy() {
  const { shared } = useDevicePreferences();
  return shared
    ? { shared, name: maskName, phone: maskPhone, email: maskEmail }
    : { shared, name: same, phone: same, email: same };
}
