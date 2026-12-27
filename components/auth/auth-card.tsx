import { FirstLight } from '@/components/brand/first-light';
import type { ReactNode } from 'react';

/** The page around a form for someone who isn't signed in. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <div className="bg-surface-muted flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <FirstLight
          size={96}
          label="Lumina"
          className="mx-auto -mt-6 mb-1 block"
        />
        <div className="bg-surface rounded-lg p-8 shadow-lg">{children}</div>
      </div>
    </div>
  );
}
