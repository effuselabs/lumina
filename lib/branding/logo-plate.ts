/**
 * The plate a salon's logo sits on (#162). Most logos sit on the theme's own
 * surface. A see-through logo of dark marks would vanish on the dark theme's,
 * so it keeps a light plate in both themes; one of light marks keeps a dark
 * one. `lib/branding/logo-image.ts` decides which when the logo is uploaded.
 *
 * No imports: the booking flow's client code reads this.
 */
export type LogoPlate = 'light' | 'dark';

/** Literal class strings, so Tailwind finds them. */
export function logoPlateClass(plate: LogoPlate | null | undefined): string {
  if (plate === 'light') return 'bg-surface dark:bg-ink-strong';
  if (plate === 'dark') return 'bg-ink-strong dark:bg-surface';
  return 'bg-surface';
}

/** A stored plate, if it is one of the two; anything else is none. */
export function plateOf(stored: string | null | undefined): LogoPlate | null {
  return stored === 'light' || stored === 'dark' ? stored : null;
}
