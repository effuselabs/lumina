/**
 * Whose visit it is, as everyone sees it (#273): the name given when it was
 * booked. A client record is found by phone or email, and a phone can be a
 * household's, so the record's name may be someone else's: Ben booking on
 * Ana's number is Ben on the calendar, with the visit on Ana's card. The
 * record's name stands in for visits that never had one of their own.
 */
export interface BookedName {
  clientName: string | null;
  client: { firstName: string; lastName: string } | null;
}

export interface VisitName {
  firstName: string;
  lastName: string;
  full: string;
}

const WALK_IN = 'Walk-in';

const fullName = (client: { firstName: string; lastName: string }) =>
  `${client.firstName} ${client.lastName}`.trim();

export function visitName({ clientName, client }: BookedName): VisitName {
  const booked = clientName?.trim();
  // The record knows which part is the first name; typed in one piece, the
  // first word is.
  if (client && (!booked || booked === fullName(client))) {
    return {
      firstName: client.firstName.trim(),
      lastName: client.lastName.trim(),
      full: fullName(client),
    };
  }
  const full = booked || WALK_IN;
  const [firstName = full, ...rest] = full.split(/\s+/);
  return { firstName, lastName: rest.join(' '), full };
}

/** The client record's name, where the visit was booked under another. */
export function nameOnFile(visit: BookedName): string | null {
  if (!visit.client) return null;
  const file = fullName(visit.client);
  return file && file !== visitName(visit).full ? file : null;
}
