import { cookies } from 'next/headers';
import {
  type DevicePreferences,
  devicePreferences,
} from '@/lib/device/shared-device';

/** This page request's device, as its cookies describe it (#163). */
export async function requestDevice(): Promise<DevicePreferences> {
  const jar = await cookies();
  return devicePreferences(name => jar.get(name)?.value);
}

/** The same, for a route handler, from the request it was given. */
export function routeDevice(request: {
  cookies: { get(name: string): { value: string } | undefined };
}): DevicePreferences {
  return devicePreferences(name => request.cookies.get(name)?.value);
}
