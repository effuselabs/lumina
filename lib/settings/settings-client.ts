import type { LogoPlate } from '@/lib/branding/logo-plate';
import type { SettingsPatch } from '@/lib/services/business-settings';
import type { WeeklyHours } from '@/lib/services/business-hours';

/**
 * The Settings page's side of `/api/businesses/[businessId]/settings`
 * (#162). Types only from the server modules, so none of their code reaches
 * the browser.
 */

/** A failure the page can say as it is. */
export class SettingsRequestError extends Error {
  constructor(
    readonly userMessage: string,
    /** For hours: the day the problem is on, by name. */
    readonly day?: string
  ) {
    super(userMessage);
    this.name = 'SettingsRequestError';
  }
}

async function read<T>(response: Response, fallback: string): Promise<T> {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const error = body?.error;
    throw new SettingsRequestError(
      typeof error === 'string' ? error : (error?.userMessage ?? fallback),
      typeof error === 'object' ? error?.day : undefined
    );
  }
  return body as T;
}

const OFFLINE = 'That didn’t save. Check the connection and try again.';
const base = (businessId: string) => `/api/businesses/${businessId}/settings`;

/** fetch, with a dropped connection said the same way as a refusal. */
async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new SettingsRequestError(OFFLINE);
  }
}

export async function saveSettings(
  businessId: string,
  patch: SettingsPatch
): Promise<void> {
  await read(
    await send(base(businessId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }),
    OFFLINE
  );
}

export async function saveSalonHours(
  businessId: string,
  week: WeeklyHours
): Promise<void> {
  await read(
    await send(`${base(businessId)}/hours`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(week),
    }),
    OFFLINE
  );
}

/** A stylist's own week, from the Staff screen (#232). */
export async function saveStylistHours(
  businessId: string,
  staffId: string,
  week: WeeklyHours
): Promise<void> {
  await read(
    await send(`/api/businesses/${businessId}/staff/${staffId}/hours`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(week),
    }),
    OFFLINE
  );
}

export interface SavedLogo {
  url: string;
  plate: LogoPlate | null;
}

export async function uploadLogo(
  businessId: string,
  file: File
): Promise<SavedLogo> {
  const form = new FormData();
  form.set('logo', file);
  const { logo } = await read<{ logo: SavedLogo }>(
    await send(`${base(businessId)}/logo`, { method: 'POST', body: form }),
    'That logo couldn’t be saved. Try again.'
  );
  return logo;
}

/** Everything the salon has, as a zip of spreadsheets (#287). */
export async function downloadSalon(businessId: string): Promise<Blob> {
  const response = await send(`/api/businesses/${businessId}/export`, {
    method: 'POST',
  });
  if (!response.ok)
    await read(response, 'The download didn’t start. Try again in a moment.');
  return response.blob();
}

export async function deleteLogo(businessId: string): Promise<void> {
  await read(
    await send(`${base(businessId)}/logo`, { method: 'DELETE' }),
    OFFLINE
  );
}
