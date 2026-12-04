import { contrastRatio } from '@/lib/design/contrast';
import {
  bookingPresets,
  defaultBookingPreset,
  palette,
} from '@/lib/design/tokens';
import { hexToOklch, maxChroma } from './support/oklch';

/**
 * The eight colours a salon can give its booking page (P4, #158), held to
 * docs/visual-language.md: the hues it names, its chroma caps, inside the
 * gamut, and readable as a shape on both themes. A preset never carries text
 * (#67, #186), so the bar is the WCAG non-text one, 3:1, against the canvas
 * the band meets and the logo plate that sits on it.
 */

const HUES: Record<keyof typeof bookingPresets, number | null> = {
  champagne: 85,
  rosewood: 15,
  terracotta: 45,
  sage: 140,
  lagoon: 200,
  midnight: 260,
  amethyst: 305,
  graphite: null, // near-neutral: chroma .015
};

const CHROMA_CAP = { dark: 0.14, light: 0.09 } as const;

const cases = Object.entries(bookingPresets).flatMap(([id, preset]) =>
  (['dark', 'light'] as const).map(theme => ({
    id: id as keyof typeof bookingPresets,
    theme,
    hex: preset[theme],
  }))
);

it('has the eight presets the visual language names', () => {
  expect(Object.keys(bookingPresets).sort()).toEqual(Object.keys(HUES).sort());
  expect(defaultBookingPreset in bookingPresets).toBe(true);
});

describe.each(cases)('$id, $theme', ({ id, theme, hex }) => {
  const colour = hexToOklch(hex);

  it('is its named hue', () => {
    const hue = HUES[id];
    if (hue === null) {
      expect(colour.c).toBeLessThan(0.02);
    } else {
      const off = Math.abs(((colour.h - hue + 540) % 360) - 180);
      expect(off).toBeLessThan(2);
    }
  });

  it("stays under the theme's chroma cap and inside 90% of the gamut", () => {
    // Hex rounding moves chroma by a few thousandths.
    expect(colour.c).toBeLessThanOrEqual(CHROMA_CAP[theme] + 0.003);
    expect(colour.c).toBeLessThanOrEqual(
      0.9 * maxChroma(colour.l, colour.h) + 0.003
    );
  });

  it('holds 3:1 against the canvas and the logo plate', () => {
    expect(contrastRatio(hex, palette[theme].canvas)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(hex, palette[theme].surface)).toBeGreaterThanOrEqual(
      3
    );
  });
});
