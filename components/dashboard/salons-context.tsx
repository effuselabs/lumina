'use client';

import { type ReactNode, createContext } from 'react';

/** Whether this person works at more than one salon, so can switch (#276). */
export const SeveralSalonsContext = createContext(false);

/** The layout is a server component, which can't reach `.Provider` itself. */
export function SeveralSalons(props: { value: boolean; children: ReactNode }) {
  return <SeveralSalonsContext.Provider {...props} />;
}
