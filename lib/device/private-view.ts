import { maskName } from '@/lib/device/mask';
import type { CalendarDay } from '@/lib/services/calendar-day';
import type { ClientCard, ClientCardVisit } from '@/lib/services/client-book';
import type { SearchResults } from '@/lib/services/dashboard-search';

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
    // That someone is away, not why.
    away: day.away.map(each => ({ ...each, kind: null, note: null })),
    visits: day.visits.map(visit => ({
      ...visit,
      health: null,
      client: {
        ...visit.client,
        lastName: initial(visit.client.lastName),
        name: maskName(visit.client.name),
        onFile: visit.client.onFile && maskName(visit.client.onFile),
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

/**
 * A client's card at the counter: first name and initial, no notes (they
 * can say anything), nothing about their health and no prices, since a
 * shared device shows no takings.
 */
export function privateCard(card: ClientCard): ClientCard {
  const hide = (visit: ClientCardVisit): ClientCardVisit => ({
    ...visit,
    price: null,
    health: null,
    bookedFor: visit.bookedFor && maskName(visit.bookedFor),
  });
  return {
    ...card,
    lastName: initial(card.lastName),
    notes: null,
    health: null,
    seesHealth: false,
    upcoming: card.upcoming.map(hide),
    history: card.history.map(hide),
  };
}

/** The ⌘K palette's results at the counter: clients by initial (#105). */
export function privateSearch(results: SearchResults): SearchResults {
  return {
    ...results,
    clients: privateClients(results.clients),
    visits: privateClients(results.visits),
  };
}
