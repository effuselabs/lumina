import { SignUpForm } from '@/components/auth/signup-form';
import { FirstLight } from '@/components/brand/first-light';
import { ClientOnly } from '@/components/ui/client-only';
import { decideSignup, isOpenSignupEnabled } from '@/lib/auth/signup-policy';
import { prisma } from '@/lib/prisma';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';

/*
 * Decided per request, not at build time: whether registration is open depends
 * on an environment variable and on whether any account exists yet.
 */
export const dynamic = 'force-dynamic';

export default async function SignUpPage() {
  const decision = decideSignup({
    openSignupEnabled: isOpenSignupEnabled(),
    existingUserCount: await prisma.user.count(),
  });

  return (
    <div className="bg-surface-muted flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        {/* The mark as sign-in shows it, without the sunrise: that is
            sign-in's moment, once a day. */}
        <FirstLight
          size={96}
          label="Lumina"
          className="mx-auto -mt-6 mb-1 block"
        />
        <div className="bg-surface rounded-lg p-8 shadow-lg">
          {decision.allowed ? (
            <ClientOnly
              fallback={
                <div className="flex justify-center py-8">
                  <Loader2 className="text-ink-muted h-6 w-6 animate-spin" />
                </div>
              }
            >
              <SignUpForm />
            </ClientOnly>
          ) : (
            /*
             * The API rejects this case regardless — this only avoids
             * presenting a form that cannot succeed.
             */
            <div className="space-y-4 text-center">
              <h1 className="text-ink-strong text-xl font-semibold">
                Registration is closed
              </h1>
              <p className="text-ink-soft text-sm">
                This Lumina instance does not accept public sign-ups. If you
                work at a salon that uses it, ask an owner to invite you.
              </p>
              <p className="text-ink-soft text-sm">
                Running your own copy?{' '}
                <a
                  className="text-ink-strong underline underline-offset-4"
                  href="https://github.com/effuselabs/lumina"
                >
                  Lumina is open source
                </a>
                .
              </p>
              <Link
                className="text-ink-strong inline-block text-sm underline underline-offset-4"
                href="/auth/signin"
              >
                Sign in instead
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const metadata = {
  title: 'Sign Up | Lumina',
  description: 'Create your Lumina account',
};
