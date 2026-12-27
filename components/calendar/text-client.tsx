import {
  type TextAbout,
  clientTexts,
  textLink,
} from '@/lib/calendar/client-texts';
import { MessageSquare } from 'lucide-react';

/**
 * Text the client from this phone, with the message already written (#285).
 * Only shown on one: a computer has nothing to send it with, and the panel
 * leaves it off a tablet the salon shares.
 */
export function TextClient({
  phone,
  about,
  ...visit
}: {
  phone: string;
  about: TextAbout;
  today: boolean;
  past: boolean;
  arrived: boolean;
}) {
  const texts = clientTexts(about, visit);
  if (texts.length === 0) return null;
  return (
    <section
      aria-labelledby="visit-text"
      className="hidden pointer-coarse:max-sm:block"
    >
      <h3
        id="visit-text"
        className="text-ink-muted mb-1 text-xs font-medium tracking-wide uppercase"
      >
        Text from this phone
      </h3>
      <ul className="divide-line-soft divide-y text-sm">
        {texts.map(({ label, body }) => (
          <li key={label}>
            <a
              href={textLink(phone, body)}
              className="text-ink-strong focus-visible:outline-focus flex min-h-11 items-center gap-2 underline-offset-4 hover:underline focus-visible:outline-2"
            >
              <MessageSquare
                className="text-ink-muted size-4"
                aria-hidden="true"
              />
              {label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
