'use client';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { motion } from '@/lib/design/tokens';
import { SHARED_DEVICE_COOKIE, deviceCookie } from '@/lib/device/shared-device';
import { hardNavigate } from '@/lib/navigation/hard-navigate';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { signIn, useSession } from 'next-auth/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';

const signInSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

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
  const [showPassword, setShowPassword] = useState(false);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrors({});
    setGeneralError('');

    try {
      // Validate form data
      const validatedData = signInSchema.parse(formData);
      document.cookie = deviceCookie(SHARED_DEVICE_COOKIE, shared ? '1' : null);

      try {
        // Use NextAuth's signIn with redirect: false to handle redirect manually
        const result = await signIn('credentials', {
          email: validatedData.email,
          password: validatedData.password,
          redirect: false,
        });

        if (result?.code === 'service_unavailable') {
          // The check itself failed (see lib/auth/authorize-credentials.ts).
          // Saying "invalid password" here sends people to reset a password
          // that was never wrong.
          setGeneralError(
            "We couldn't reach our servers to check your sign-in. Your details may be fine — please try again in a moment."
          );
        } else if (result?.code === 'too_many_attempts') {
          setGeneralError(
            'Too many tries. Wait 15 minutes, then sign in again.'
          );
        } else if (result?.error) {
          setGeneralError('Invalid email or password. Please try again.');
        } else if (result?.ok) {
          goToDashboard();
        } else {
          setGeneralError('Authentication failed. Please try again.');
        }
      } catch (_signInError) {
        setGeneralError('Authentication failed. Please try again.');
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        const fieldErrors: Record<string, string> = {};
        error.issues.forEach(err => {
          if (err.path[0]) {
            fieldErrors[err.path[0] as string] = err.message;
          }
        });
        setErrors(fieldErrors);
      } else {
        setGeneralError('An unexpected error occurred');
      }
    } finally {
      setIsLoading(false);
    }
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
        <Alert variant="destructive" role="alert" aria-live="polite">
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
            error={Boolean(errors.email)}
          />
          {errors.email && (
            <p className="text-ink-error text-sm">{errors.email}</p>
          )}
        </div>

        <div
          className={`space-y-2 ${reveal(1).className}`}
          style={reveal(1).style}
        >
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={formData.password}
              onChange={handleInputChange}
              placeholder="Enter your password"
              disabled={isLoading}
              className="pr-10"
              error={Boolean(errors.password)}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="text-ink-muted hover:text-ink-strong absolute top-1/2 right-3 -translate-y-1/2"
              disabled={isLoading}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password && (
            <p className="text-ink-error text-sm">{errors.password}</p>
          )}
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
              Like the front desk&apos;s. Hides surnames, phone numbers and
              takings, covers the screen after 2 minutes and signs out after 30.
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
              Signing in...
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
