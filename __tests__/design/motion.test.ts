import { motion } from '@/lib/design/tokens';

/**
 * The springs in tokens.ts are derived, not drawn (#155). Each `linear()`
 * is a mass-1 spring released from rest at 0 towards 1, sampled at 32 even
 * steps over the time it takes to settle within 1%. This solves the same
 * spring exactly and checks every stop, so the stiffness and damping in the
 * file and the curve the browser runs cannot drift apart.
 */

/** Position at `t` seconds of a mass-1 spring from rest at 0 towards 1. */
function position(stiffness: number, damping: number, t: number): number {
  const natural = Math.sqrt(stiffness);
  const ratio = damping / (2 * natural);
  if (ratio < 1) {
    const damped = natural * Math.sqrt(1 - ratio * ratio);
    return (
      1 -
      Math.exp(-ratio * natural * t) *
        (Math.cos(damped * t) +
          ((ratio * natural) / damped) * Math.sin(damped * t))
    );
  }
  const spread = Math.sqrt(ratio * ratio - 1);
  const slow = -natural * (ratio - spread);
  const fast = -natural * (ratio + spread);
  const a = fast / (slow - fast);
  return 1 + a * Math.exp(slow * t) + (-1 - a) * Math.exp(fast * t);
}

/** When the spring last strays more than 1% from its target, in ms. */
function settleMs(stiffness: number, damping: number): number {
  let last = 0;
  for (let ms = 0; ms <= 1000; ms += 1) {
    if (Math.abs(position(stiffness, damping, ms / 1000) - 1) > 0.01) {
      last = ms;
    }
  }
  return last;
}

const stops = (easing: string) =>
  easing
    .replace(/^linear\(|\)$/g, '')
    .split(',')
    .map(Number);

describe.each(Object.entries(motion.spring))('the %s spring', (_, spring) => {
  it('lasts as long as it takes to settle, within 6 ms', () => {
    expect(
      Math.abs(settleMs(spring.stiffness, spring.damping) - spring.durationMs)
    ).toBeLessThanOrEqual(6);
  });

  it('has 32 stops from 0 to exactly 1', () => {
    const values = stops(spring.easing);
    expect(values).toHaveLength(32);
    expect(values[0]).toBe(0);
    expect(values[31]).toBe(1);
  });

  it('follows the spring at every stop', () => {
    const values = stops(spring.easing);
    values.slice(0, -1).forEach((value, i) => {
      const t = ((i / 31) * spring.durationMs) / 1000;
      expect(value).toBeCloseTo(
        position(spring.stiffness, spring.damping, t),
        3
      );
    });
  });

  it('stays within the 240 ms ceiling', () => {
    expect(spring.durationMs).toBeLessThanOrEqual(motion.durationMs.slow);
  });
});

describe('overshoot', () => {
  const peak = (stiffness: number, damping: number) =>
    Math.max(
      ...Array.from({ length: 1000 }, (_, ms) =>
        position(stiffness, damping, ms / 1000)
      )
    );

  it('is none for snappy and smooth', () => {
    for (const name of ['snappy', 'smooth'] as const) {
      const { stiffness, damping } = motion.spring[name];
      expect(peak(stiffness, damping)).toBeLessThan(1.001);
    }
  });

  it('is about 3% for bounce, which only small elements use', () => {
    const { stiffness, damping } = motion.spring.bounce;
    expect(peak(stiffness, damping)).toBeGreaterThan(1.02);
    expect(peak(stiffness, damping)).toBeLessThan(1.03);
  });
});

describe('durations', () => {
  it('rise in order and never pass the 240 ms ceiling', () => {
    const values = Object.values(motion.durationMs);
    expect(values).toEqual([...values].sort((a, b) => a - b));
    expect(Math.max(...values)).toBe(240);
    expect(motion.reducedMaxMs).toBeLessThanOrEqual(150);
  });
});

describe('the sign-in sunrise', () => {
  const { horizonMs, sunMs, revealFromMs, revealStepMs, withinMs } =
    motion.sunrise;

  it('is the only motion past the ceiling, and done within 800 ms', () => {
    expect(withinMs).toBe(800);
    expect(horizonMs + sunMs).toBeLessThanOrEqual(withinMs);
  });

  it("has the form's four pieces in place before it ends", () => {
    const lastStarts = revealFromMs + 3 * revealStepMs;
    expect(lastStarts + motion.durationMs.fast).toBeLessThanOrEqual(withinMs);
  });
});
