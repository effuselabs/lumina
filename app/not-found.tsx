import { buttonVariants } from '@/components/ui/button-variants';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Page not found' };

/**
 * An address with nothing at it: mistyped, or a salon's link that has
 * changed. It once asked a stranger to sign in instead (#251).
 */
export default function NotFound() {
  return (
    <main
      id="main-content"
      className="bg-canvas flex min-h-screen items-center justify-center px-4 py-16"
    >
      <div className="max-w-md text-center">
        <h1 className="text-ink-strong mb-2 text-xl font-semibold">
          There’s no page here
        </h1>
        <p className="text-ink-soft mb-6">
          Check the address for a typing mistake. If a salon sent you this link,
          ask them for a new one.
        </p>
        <Link href="/" className={buttonVariants({ variant: 'outline' })}>
          Go to the home page
        </Link>
      </div>
    </main>
  );
}
