import { type ReactNode } from 'react';

// The page runs in the browser, which can't set its own title.
export const metadata = { title: 'Your booking' };

export default function BookingLayout({ children }: { children: ReactNode }) {
  return <main id="main-content">{children}</main>;
}
