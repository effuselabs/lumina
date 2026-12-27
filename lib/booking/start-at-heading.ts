/**
 * Move to a new screen's heading, the one marked `data-step-heading`: focus,
 * so a screen reader says where the client is, and the page back up to it.
 * Focus alone scrolls only as far as it must, which left a step at the foot of
 * a phone when the service before it was far down the list (#286). A heading
 * near the top already stays put.
 */
export function startAtHeading() {
  const heading = document.querySelector<HTMLElement>('[data-step-heading]');
  if (!heading) return;
  heading.focus({ preventScroll: true });
  const { top } = heading.getBoundingClientRect();
  // A page still gliding from before stops here, even with nowhere to go.
  scrollBy({
    top: top < 0 || top > innerHeight / 3 ? top - 24 : 0,
    behavior: 'instant',
  });
}
