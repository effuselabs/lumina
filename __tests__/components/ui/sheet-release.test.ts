import {
  CLOSE_SHARE,
  FLICK_SPEED,
  releaseVelocity,
  shouldClose,
} from '../../../components/ui/sheet-release';

describe('releaseVelocity', () => {
  it('is zero with nothing to measure', () => {
    expect(releaseVelocity([])).toBe(0);
    expect(releaseVelocity([{ y: 40, t: 10 }])).toBe(0);
  });

  it('measures px per ms over the recent samples', () => {
    expect(
      releaseVelocity([
        { y: 0, t: 0 },
        { y: 30, t: 50 },
        { y: 60, t: 100 },
      ])
    ).toBeCloseTo(0.6);
  });

  it('ignores a slow start, so a late flick still counts', () => {
    const samples = [
      { y: 0, t: 0 },
      { y: 10, t: 400 },
      { y: 20, t: 800 },
      { y: 80, t: 860 },
    ];
    expect(releaseVelocity(samples)).toBeCloseTo(1);
  });

  it('reads a finger that stopped before letting go as still', () => {
    expect(
      releaseVelocity([
        { y: 0, t: 0 },
        { y: 120, t: 60 },
        { y: 120, t: 300 },
      ])
    ).toBe(0);
  });
});

describe('shouldClose', () => {
  const height = 600;

  it('stays open when the sheet has not moved down', () => {
    expect(shouldClose(0, height, 2)).toBe(false);
  });

  it('closes on a flick, however short', () => {
    expect(shouldClose(20, height, FLICK_SPEED)).toBe(true);
  });

  it('closes a slow drag only past a third of the height', () => {
    expect(shouldClose(height * CLOSE_SHARE - 1, height, 0.1)).toBe(false);
    expect(shouldClose(height * CLOSE_SHARE, height, 0.1)).toBe(true);
  });
});
