/** Save something fetched as a file on this device. */
export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Safari reads it after the click has returned.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** "2026-12-27", on this device's calendar, for a file's name. */
export const fileDay = () => new Date().toLocaleDateString('en-CA');
