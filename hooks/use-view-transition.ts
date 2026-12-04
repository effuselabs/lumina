'use client';

import { useCallback } from 'react';
import { flushSync } from 'react-dom';

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => unknown;
};

/**
 * Run a state change as a View Transition (docs/visual-language.md,
 * "Motion"): the browser snapshots the page, React renders the change
 * synchronously inside the callback, and elements that share a
 * `view-transition-name` on both sides morph from one to the other. The
 * durations and easing are in the generated stylesheet
 * (`viewTransitionBlock` in lib/design/tokens.ts).
 *
 * The page changes either way. Without the API (Firefox before 144, older
 * Safari), or when the person prefers reduced motion, the change simply
 * happens. Not Next 15's experimental flag: that switches the App Router to
 * React's experimental build.
 */
export function useViewTransition(): (update: () => void) => void {
  return useCallback((update: () => void) => {
    const doc = document as ViewTransitionDocument;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || still) {
      update();
      return;
    }
    doc.startViewTransition(() => {
      flushSync(update);
    });
  }, []);
}
