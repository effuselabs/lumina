/**
 * When a dragged bottom sheet should close on release, and how fast it was
 * moving. This is the velocity helper visual-language.md budgets instead of
 * an animation library: a flick closes the sheet however far it travelled,
 * and a slow drag closes it only past a third of its height.
 */

/** Downward speed, in px per ms, that counts as a flick. */
export const FLICK_SPEED = 0.5;

/** The share of the sheet's height a slow drag must pass to close it. */
export const CLOSE_SHARE = 1 / 3;

/** Samples older than this are ignored when measuring the speed. */
const WINDOW_MS = 100;

export interface DragSample {
  /** The pointer's distance below where the drag began, in px. */
  y: number;
  /** event.timeStamp, in ms. */
  t: number;
}

/**
 * The speed over the last WINDOW_MS of samples, in px per ms; positive is
 * downward. Zero when there is too little to measure.
 */
export function releaseVelocity(samples: readonly DragSample[]): number {
  const last = samples.at(-1);
  if (!last) return 0;
  const first =
    samples.find(sample => last.t - sample.t <= WINDOW_MS) ?? samples[0];
  const elapsed = last.t - first.t;
  return elapsed > 0 ? (last.y - first.y) / elapsed : 0;
}

export function shouldClose(
  offset: number,
  height: number,
  velocity: number
): boolean {
  if (offset <= 0) return false;
  return velocity >= FLICK_SPEED || offset >= height * CLOSE_SHARE;
}
