import type { CloseTill } from '@/lib/services/till';

/** Close a day (#269). Answers with what went wrong, or null. */
export async function closeDay(
  businessId: string,
  close: CloseTill
): Promise<string | null> {
  const offline = 'That didn’t save. Check the connection and try again.';
  try {
    const response = await fetch(`/api/businesses/${businessId}/till`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(close),
    });
    if (response.ok) return null;
    const body = await response.json().catch(() => null);
    return typeof body?.error === 'string' ? body.error : offline;
  } catch {
    return offline;
  }
}
