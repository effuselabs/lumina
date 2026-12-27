'use client';

import {
  FieldError,
  errorProps,
  focusFirstError,
} from '@/components/auth/form-field';
import { PasswordInput } from '@/components/auth/password-input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ClientSelect } from '@/components/ui/client-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectItem } from '@/components/ui/select';
import { CheckCircle, Loader2 } from 'lucide-react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { z } from '@/lib/validations/browser-zod';

const signUpSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Enter your email, like name@example.com'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  businessName: z
    .string()
    .min(2, 'Business name must be at least 2 characters')
    .optional(),
  role: z.enum(['OWNER', 'STAFF']).default('OWNER'),
});

export function SignUpForm() {
  const router = useRouter();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    businessName: '',
    role: 'OWNER' as 'OWNER' | 'STAFF',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [generalError, setGeneralError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    // On screen, and the fields usable again, before focus arrives.
    const refuse = (found: Record<string, string>) => {
      flushSync(() => {
        setErrors(found);
        setIsLoading(false);
      });
      focusFirstError(form, found);
    };
    setIsLoading(true);
    setErrors({});
    setGeneralError('');

    try {
      // Validate form data
      const validatedData = signUpSchema.parse({
        ...formData,
        // Left blank, or never shown to someone joining as staff.
        businessName: formData.businessName || undefined,
      });

      // Register user
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(validatedData),
      });

      const result = await response.json();

      if (!result.success) {
        if (result.errors) {
          refuse(result.errors);
        } else {
          setGeneralError(result.message || 'Registration failed');
        }
        return;
      }

      // Registration successful
      setSuccess(true);

      // Auto sign in after successful registration
      setTimeout(async () => {
        const signInResult = await signIn('credentials', {
          email: validatedData.email,
          password: validatedData.password,
          redirect: false,
        });

        if (signInResult?.ok) {
          // On to setting up the salon, its name already answered.
          const salon = validatedData.businessName?.trim();
          router.push(
            salon
              ? `/onboarding?salon=${encodeURIComponent(salon)}`
              : '/onboarding'
          );
          router.refresh();
        } else {
          router.push('/auth/signin');
        }
      }, 2000);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const fieldErrors: Record<string, string> = {};
        error.issues.forEach(err => {
          if (err.path[0]) {
            fieldErrors[err.path[0] as string] = err.message;
          }
        });
        refuse(fieldErrors);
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

  const handleRoleChange = (value: string) => {
    if (value === 'OWNER' || value === 'STAFF') {
      setFormData(prev => ({ ...prev, role: value }));
    }
  };

  if (success) {
    return (
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="flex justify-center">
          <CheckCircle className="h-16 w-16 text-green-500" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Account Created!</h1>
          <p className="mt-2">Welcome to Lumina! Signing you in...</p>
        </div>
        <div className="flex justify-center">
          <Loader2 className="text-ink-muted h-6 w-6 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold">Create your account</h1>
        <p className="mt-2">Get started with Lumina today</p>
      </div>

      {generalError && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{generalError}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="role">Account Type</Label>
          <ClientSelect
            value={formData.role}
            onValueChange={handleRoleChange}
            disabled={isLoading}
            placeholder="Select account type"
          >
            <SelectItem value="OWNER">Business Owner</SelectItem>
            <SelectItem value="STAFF">Staff Member</SelectItem>
          </ClientSelect>
        </div>

        <div className="space-y-2">
          <Label htmlFor="name">Full Name</Label>
          <Input
            id="name"
            name="name"
            type="text"
            value={formData.name}
            onChange={handleInputChange}
            placeholder="Enter your full name"
            disabled={isLoading}
            autoComplete="name"
            {...errorProps('name', errors.name)}
          />
          <FieldError id="name">{errors.name}</FieldError>
        </div>

        <div className="space-y-2">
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

        {formData.role === 'OWNER' && (
          <div className="space-y-2">
            <Label htmlFor="businessName">Business Name</Label>
            <Input
              id="businessName"
              name="businessName"
              type="text"
              value={formData.businessName}
              onChange={handleInputChange}
              placeholder="Enter your business name"
              disabled={isLoading}
              autoComplete="organization"
              {...errorProps('businessName', errors.businessName)}
            />
            <FieldError id="businessName">{errors.businessName}</FieldError>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            name="password"
            value={formData.password}
            onChange={handleInputChange}
            placeholder="Create a password"
            disabled={isLoading}
            autoComplete="new-password"
            {...errorProps('password', errors.password)}
          />
          <FieldError id="password">{errors.password}</FieldError>
          <p className="text-xs">Password must be at least 8 characters long</p>
        </div>

        <Button type="submit" className="w-full" disabled={isLoading}>
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : (
            'Create account'
          )}
        </Button>
      </form>

      <div className="text-center text-sm">
        <span>Already have an account? </span>
        <a
          href="/auth/signin"
          className="text-ink-strong font-medium underline decoration-1 underline-offset-4 hover:decoration-2"
        >
          Sign in
        </a>
      </div>
    </div>
  );
}
