'use client';

import { SessionProvider } from 'next-auth/react';
import type { ReactNode } from 'react';

/**
 * The signed-in session, for the few client components that read it with
 * `useSession` (sign-in, onboarding). Kept out of the root layout so that
 * pages nobody signs in to, /book above all, do not ship NextAuth's client
 * (#218). Signing out needs no provider.
 */
export function AuthSessionProvider({ children }: { children: ReactNode }) {
  return (
    <SessionProvider
      basePath="/api/auth"
      refetchInterval={5 * 60}
      refetchOnWindowFocus={false}
    >
      {children}
    </SessionProvider>
  );
}
