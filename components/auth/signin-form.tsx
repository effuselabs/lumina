'use client';

import {
  FieldError,
  errorProps,
  focusFirstError,
} from '@/components/auth/form-field';
import { PasswordInput } from '@/components/auth/password-input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { motion } from '@/lib/design/tokens';
import { SHARED_DEVICE_COOKIE, deviceCookie } from '@/lib/device/shared-device';
import { hardNavigate } from '@/lib/navigation/hard-navigate';
import { Loader2 } from 'lucide-react';
import { signIn, useSession } from 'next-auth/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { z } from '@/lib/validations/browser-zod';

const signInSchema = z.object({
  email: z.string().email('Enter your email, like name@example.com'),
  password: z.string().min(1, 'Enter your password'),
});

/** Signs in, and says what went wrong if it didn't work. */
async function trySignIn(
  credentials: z.infer<typeof signInSchema>
): Promise<string | null> {
  try {
    // redirect: false, so this form handles where to go next.
    const result = await signIn('credentials', {
      ...credentials,
      redirect: false,
    });
    switch (result?.code) {
      case 'service_unavailable':
        // The check itself failed (see lib/auth/authorize-credentials.ts).
        // Saying the password is wrong here sends people to reset one that
        // never was.
        return "Lumina couldn't check your sign-in. Your details may be fine. Try again in a moment.";
      case 'too_many_attempts':
        return 'Too many tries. Wait 15 minutes, then sign in again.';
    }
    if (result?.error) return "That email and password don't match.";
    if (result?.ok) return null;
  } catch {
    // Said below.
  }
  return "Sign-in didn't work. Check your connection, then try again.";
}

/**
 * The last beat of the sign-in sunrise: the form arrives a piece at a time,
 * 35 ms apart. Opacity only, and never in the way: every field takes input
 * while it fades. Nothing moves under reduced motion.
 */
function reveal(step: number): {
  className: string;
  style: React.CSSProperties;
} {
  const { revealFromMs, revealStepMs } = motion.sunrise;
  return {
    className: 'motion-safe:animate-reveal',
    style: { animationDelay: `${revealFromMs + step * revealStepMs}ms` },
  };
}

export function SignInForm() {
  const { data: session, status } = useSession();

  const [mounted, setMounted] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [generalError, setGeneralError] = useState('');
  // Remembered per device (#163): the box starts as this device was left.
  const [shared, setShared] = useState(false);

  // Leave for the dashboard once. A successful sign-in also refreshes the
  // session, which fires the "already signed in" effect below; navigating
  // from both cancelled the first navigation and loaded the page twice.
  const leaving = useRef(false);
  const goToDashboard = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    hardNavigate('/dashboard');
  }, []);

  useEffect(() => {
    setMounted(true);
    setShared(
      document.cookie.split('; ').includes(`${SHARED_DEVICE_COOKIE}=1`)
    );
  }, []);

  // Redirect if already authenticated
  useEffect(() => {
    if (status === 'authenticated' && session) {
      goToDashboard();
    }
  }, [session, status, goToDashboard]);

  // Show loading state while session is being determined
  if (status === 'loading' || !mounted) {
    return (
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-ink-strong text-2xl font-bold">Welcome back</h1>
          <p className="text-ink-soft mt-2">Sign in to your Lumina account</p>
        </div>
        <div className="flex justify-center py-8">
          <Loader2 className="text-ink-muted h-6 w-6 animate-spin" />
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setGeneralError('');

    const entered = signInSchema.safeParse(formData);
    if (!entered.success) {
      const found: Record<string, string> = {};
      for (const issue of entered.error.issues) {
        found[String(issue.path[0])] ??= issue.message;
      }
      // On screen before focus arrives, so it is read out with the field.
      flushSync(() => setErrors(found));
      focusFirstError(form, found);
      return;
    }

    setErrors({});
    setIsLoading(true);
    document.cookie = deviceCookie(SHARED_DEVICE_COOKIE, shared ? '1' : null);

    const problem = await trySignIn(entered.data);
    if (!problem) {
      setIsLoading(false);
      goToDashboard();
      return;
    }
    // The fields were disabled while it was checked, which drops focus.
    flushSync(() => {
      setGeneralError(problem);
      setIsLoading(false);
    });
    focusFirstError(form, { password: problem });
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  return (
    <div className="w-full max-w-md space-y-6">
      <div className="text-center">
        <h1 className="text-ink-strong text-2xl font-bold">Welcome back</h1>
        <p className="text-ink-soft mt-2">Sign in to your Lumina account</p>
      </div>

      {generalError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{generalError}</AlertDescription>
        </Alert>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-4"
        noValidate
        aria-label="Sign in form"
      >
        <div
          className={`space-y-2 ${reveal(0).className}`}
          style={reveal(0).style}
        >
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            value={formData.email}
            onChange={handleInputChange}
            placeholder="Enter your email"
            disabled={isLoading}
            autoComplete="username"
            {...errorProps('email', errors.email)}
          />
          <FieldError id="email">{errors.email}</FieldError>
        </div>

        <div
          className={`space-y-2 ${reveal(1).className}`}
          style={reveal(1).style}
        >
          <div className="flex items-baseline justify-between gap-4">
            <Label htmlFor="password">Password</Label>
            <a
              href="/auth/forgot-password"
              className="text-ink-soft hover:text-ink-strong focus-visible:outline-focus rounded-sm text-sm underline decoration-1 underline-offset-4 focus-visible:outline-2 pointer-coarse:-my-3 pointer-coarse:py-3"
            >
              Forgot it?
            </a>
          </div>
          <PasswordInput
            id="password"
            name="password"
            value={formData.password}
            onChange={handleInputChange}
            placeholder="Enter your password"
            disabled={isLoading}
            autoComplete="current-password"
            {...errorProps('password', errors.password)}
          />
          <FieldError id="password">{errors.password}</FieldError>
        </div>

        <div
          className={`flex items-start gap-3 ${reveal(2).className}`}
          style={reveal(2).style}
        >
          <Checkbox
            id="shared-device"
            checked={shared}
            onCheckedChange={value => setShared(value === true)}
            disabled={isLoading}
            aria-describedby="shared-device-note"
            className="mt-0.5"
          />
          <div className="text-sm">
            <Label htmlFor="shared-device">This is a shared device</Label>
            <p id="shared-device-note" className="text-ink-soft">
              Like the front desk&apos;s. Hides last names, phone numbers and
              sales, covers the screen after 2 minutes and signs out after 30.
            </p>
          </div>
        </div>

        <Button
          type="submit"
          className={`w-full ${reveal(2).className}`}
          style={reveal(2).style}
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Signing in…
            </>
          ) : (
            'Sign in'
          )}
        </Button>
      </form>

      <div
        className={`text-center text-sm ${reveal(3).className}`}
        style={reveal(3).style}
      >
        <span className="text-ink-soft">Don&apos;t have an account? </span>
        <a
          href="/auth/signup"
          className="text-ink-strong font-medium underline decoration-1 underline-offset-4 hover:decoration-2"
        >
          Sign up
        </a>
      </div>
    </div>
  );
}
