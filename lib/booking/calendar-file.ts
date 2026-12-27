/**
 * An appointment as a calendar file (RFC 5545), so a client can add it to
 * whatever calendar their phone uses. Written out by hand: one event, a
 * dozen lines, no dependency.
 */

export interface CalendarEvent {
  uid: string;
  start: Date;
  end: Date;
  title: string;
  location?: string;
  description?: string;
}

/** `20261210T223000Z`: every time in UTC, so no zone table is needed. */
function stamp(instant: Date): string {
  return instant
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** Commas, semicolons, backslashes and newlines are escaped in TEXT values. */
function text(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/[,;]/g, match => `\\${match}`)
    .replace(/\r?\n/g, '\\n');
}

/** Hand the visit to whatever calendar this device opens such a file with. */
export function saveToCalendar(event: CalendarEvent): void {
  const url = URL.createObjectURL(
    new Blob([calendarFile(event)], { type: 'text/calendar' })
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'appointment.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function calendarFile(event: CalendarEvent, now = new Date()): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Lumina//Booking//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(event.start)}`,
    `DTEND:${stamp(event.end)}`,
    `SUMMARY:${text(event.title)}`,
    ...(event.location ? [`LOCATION:${text(event.location)}`] : []),
    ...(event.description ? [`DESCRIPTION:${text(event.description)}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
