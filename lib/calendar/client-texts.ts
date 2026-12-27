/**
 * Texts the desk sends from its own phone (#285). The words are a start: the
 * phone opens them in its own messages, where they can be changed and are only
 * sent by whoever is holding it.
 */

export interface TextAbout {
  firstName: string;
  salon: string;
  stylist: string;
  /** "Tuesday, December 29" */
  day: string;
  /** "2:30 PM" */
  time: string;
}

export interface ClientText {
  label: string;
  body: string;
}

/** What is worth texting now, by where the visit has got to. */
export function clientTexts(
  { firstName, salon, stylist, day, time }: TextAbout,
  visit: { today: boolean; past: boolean; arrived: boolean }
): ClientText[] {
  if (visit.past || visit.arrived) return [];
  const hello = `Hi ${firstName}, it’s ${salon}.`;
  return [
    {
      label: 'Ask if they’re coming',
      body: `${hello} You’re booked with ${stylist} on ${day} at ${time}. Does that still work for you?`,
    },
    ...(visit.today
      ? [
          {
            label: 'Say you’re running late',
            body: `${hello} ${stylist} is running about 15 minutes late for your ${time} visit. Sorry about the wait.`,
          },
        ]
      : []),
    {
      label: 'Ask to move it',
      body: `${hello} We need to move your visit on ${day} at ${time}. Sorry about that. What other times would suit you?`,
    },
  ];
}

/**
 * A link that opens the phone's messages, addressed and written. Messages on
 * an iPhone reads what follows `&` and Android what follows `?`; both skip
 * what they don't know.
 */
export const textLink = (phone: string, body: string) =>
  `sms:${phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(body)}`;
