/**
 * How the client book (#164) words a client: their visits, when they are
 * next in, their phone. Pure, so the server and the sheet say it the same
 * way and tests can pin it.
 */

interface Visit {
  /** An instant, as ISO. */
  at: string;
  stylist: string;
}

/** "+12045550199" → "(204) 555-0199"; anything else as stored. */
export function displayPhone(phone: string): string {
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : phone;
}

const sameYear = (a: Date, b: Date, timezone: string) => {
  const year = (date: Date) =>
    new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      timeZone: timezone,
    }).format(date);
  return year(a) === year(b);
};

/** "Nov 20", or "Nov 20, 2024" from another year, at the salon. */
export function shortDate(iso: string, timezone: string, now: Date): string {
  const date = new Date(iso);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear(date, now, timezone) ? {} : { year: 'numeric' }),
    timeZone: timezone,
  }).format(date);
}

/** "Thu, Dec 12, 2:30 PM" at the salon. */
export function visitWhen(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: timezone,
  }).format(new Date(iso));
}

/**
 * "4 visits, last Nov 20 with Emma", "1 visit, Mar 2, 2024 with Mike",
 * "No visits yet".
 */
export function visitsLine(
  client: { visits: number; lastVisit: Visit | null },
  timezone: string,
  now: Date
): string {
  if (client.visits === 0 || !client.lastVisit) return 'No visits yet';
  const when = shortDate(client.lastVisit.at, timezone, now);
  const with_ = `with ${client.lastVisit.stylist}`;
  return client.visits === 1
    ? `1 visit, ${when} ${with_}`
    : `${client.visits} visits, last ${when} ${with_}`;
}

/** A–Z by the first letter of the first name; anything else under "#". */
export function letterOf(firstName: string): string {
  const first = Array.from(firstName.trim())[0] ?? '';
  const plain = first.normalize('NFD').replace(/\p{Diacritic}/gu, '');
  return /^[a-z]$/i.test(plain) ? plain.toUpperCase() : '#';
}

/** Rows in their order, cut into runs under each letter. */
export function byLetter<Row extends { firstName: string }>(
  rows: Row[]
): { letter: string; rows: Row[] }[] {
  const groups: { letter: string; rows: Row[] }[] = [];
  for (const row of rows) {
    const letter = letterOf(row.firstName);
    const last = groups.at(-1);
    if (last?.letter === letter) last.rows.push(row);
    else groups.push({ letter, rows: [row] });
  }
  return groups;
}
