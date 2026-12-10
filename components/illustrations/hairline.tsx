import type { SVGProps } from 'react';

/**
 * Empty-state drawings (docs/visual-language.md): flat hairlines of salon
 * things, the line in the text colour at 14% with one stroke in gold. Never
 * isometric, never filled.
 */
function Drawing({
  children,
  accent,
  ...props
}: SVGProps<SVGSVGElement> & { accent: string }) {
  return (
    <svg
      viewBox="0 0 96 96"
      width="96"
      height="96"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <g stroke="currentColor" strokeOpacity="0.14" strokeWidth="1">
        {children}
      </g>
      <path
        d={accent}
        className="text-ink-gold"
        stroke="currentColor"
        strokeWidth="1"
      />
    </svg>
  );
}

/** A styling chair, side on: the client book. */
export function ChairDrawing(props: SVGProps<SVGSVGElement>) {
  return (
    <Drawing accent="M37 13h12" {...props}>
      {/* Back and headrest */}
      <path d="M34 56V24a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v32" />
      <path d="M43 18v-5" />
      {/* Arm */}
      <path d="M46 44h22a4 4 0 0 1 4 4v8" />
      {/* Seat */}
      <path d="M30 56h44v6a4 4 0 0 1-4 4H34a4 4 0 0 1-4-4z" />
      {/* Footrest */}
      <path d="M70 66l8 12h-9" />
      {/* Column and base */}
      <path d="M50 66v16" />
      <path d="M32 84a18 3 0 0 0 36 0" />
      <path d="M32 84a18 3 0 0 1 36 0" />
    </Drawing>
  );
}

/** A mirror on its stand: the team. */
export function MirrorDrawing(props: SVGProps<SVGSVGElement>) {
  return (
    <Drawing accent="M39 30c2-6 6-10 12-11" {...props}>
      <ellipse cx="48" cy="40" rx="20" ry="27" />
      <ellipse cx="48" cy="40" rx="16" ry="23" />
      <path d="M48 67v15" />
      <path d="M36 84h24" />
    </Drawing>
  );
}

/** Open scissors: the menu. */
export function ScissorsDrawing(props: SVGProps<SVGSVGElement>) {
  return (
    <Drawing accent="M56 58L22 20" {...props}>
      {/* The other blade, crossing it at the pivot */}
      <path d="M40 58L78 18" />
      {/* Handles */}
      <circle cx="34" cy="68" r="9" />
      <circle cx="62" cy="68" r="9" />
      <circle cx="48" cy="50" r="2" />
    </Drawing>
  );
}
