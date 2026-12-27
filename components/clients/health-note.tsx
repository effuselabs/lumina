import { HeartPulse } from 'lucide-react';

/** Allergies and health (#283), set apart so it is seen before the rest. */
export function HealthNote({ said }: { said: string[] }) {
  if (said.length === 0) return null;
  return (
    <section
      aria-label="Allergies and health"
      className="bg-tint-warning border-line-warning rounded-lg border px-4 py-3 text-sm"
    >
      <h3 className="text-ink-warning flex items-center gap-2 font-semibold">
        <HeartPulse className="size-4" aria-hidden="true" />
        Allergies and health
      </h3>
      {said.map(each => (
        <p key={each} className="text-ink-strong mt-1 whitespace-pre-line">
          {each}
        </p>
      ))}
    </section>
  );
}
