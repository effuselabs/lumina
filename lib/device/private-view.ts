import { maskName } from '@/lib/device/mask';
import type { CalendarDay } from '@/lib/services/calendar-day';

/**
 * What a shared device is sent (P6, #163): clients by first name and
 * initial, decided on the server so the full name never reaches the counter.
 * Phone numbers and emails still travel, masked on screen until tapped,
 * since tapping is how the desk calls a client back.
 */

/** "Martinez" → "M.". */
const initial = (last: string) =>
  last.trim() ? `${Array.from(last.trim())[0]}.` : '';

export function privateDay(day: CalendarDay): CalendarDay {
  return {
    ...day,
    visits: day.visits.map(visit => ({
      ...visit,
      client: {
        ...visit.client,
        lastName: initial(visit.client.lastName),
        name: maskName(visit.client.name),
      },
    })),
  };
}

export function privateClients<Client extends { lastName: string }>(
  clients: Client[]
): Client[] {
  return clients.map(client => ({
    ...client,
    lastName: initial(client.lastName),
  }));
}
