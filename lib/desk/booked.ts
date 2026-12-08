import { useEffect, useState } from 'react';

/**
 * Said on `window` when the desk books something, so whatever shows
 * appointments — the calendar, the list — reloads without knowing about the
 * sheet. (Server-rendered pages are refreshed by the sheet itself.)
 */
const BOOKED = 'lumina:booked';

export function announceBooked(): void {
  window.dispatchEvent(new Event(BOOKED));
}

/** A number that goes up each time the desk books: a dependency to reload on. */
export function useBookedRevision(): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const bump = () => setRevision(value => value + 1);
    window.addEventListener(BOOKED, bump);
    return () => window.removeEventListener(BOOKED, bump);
  }, []);
  return revision;
}
