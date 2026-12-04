import { ReactNode } from 'react';

/**
 * A screen's heading. Focus moves to it when the screen changes, so a screen
 * reader announces where the client is and the page scrolls to it.
 */
export function StepHeading({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      tabIndex={-1}
      data-step-heading
      className="text-ink-strong scroll-mt-6 text-xl font-semibold tracking-tight outline-none"
    >
      {children}
    </h2>
  );
}
