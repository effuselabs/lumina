import { decideSignup, isOpenSignupEnabled } from '@/lib/auth/signup-policy';
import { prisma } from '@/lib/prisma';
import {
  clientAddress,
  signUpLimits,
  takeAttempt,
} from '@/lib/security/attempts';
import { hash } from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

const registerSchema = z.object({
  name: z.string().min(2, 'Enter your name'),
  email: z.string().email('Enter your email, like name@example.com'),
  password: z.string().min(8, 'Use at least 8 characters'),
  businessName: z
    .string()
    .min(2, 'Enter the salon’s name, or leave it empty for now')
    .optional(),
  // No `role`. It used to be accepted from the request body and defaulted to
  // OWNER, so a caller could name their own privileges. Registration creates
  // the owner of a new business and nothing else; staff arrive through
  // /api/staff/invite/accept, which carries a single-use token.
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, email, password } = registerSchema.parse(body);

    // Is anyone allowed to create an account here at all?
    const decision = decideSignup({
      openSignupEnabled: isOpenSignupEnabled(),
      existingUserCount: await prisma.user.count(),
    });

    if (!decision.allowed) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Sign-ups are closed here. Ask the salon’s owner for an invitation.',
        },
        { status: 403 }
      );
    }

    if (!(await takeAttempt(signUpLimits(clientAddress(request.headers))))) {
      return NextResponse.json(
        {
          success: false,
          message: 'Too many sign-ups from here. Wait an hour, then try again.',
        },
        { status: 429 }
      );
    }

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          message:
            'There’s already an account with that email. Sign in instead.',
        },
        { status: 400 }
      );
    }

    // Hash password
    const hashedPassword = await hash(password, 12);

    // Create user
    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        role: 'OWNER',
      },
    });

    // Note: Business creation is handled during the onboarding process
    // Users will be redirected to onboarding after successful registration

    return NextResponse.json({
      success: true,
      message: 'Account created',
      data: {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    });
  } catch (error) {
    console.error('Registration error:', error);

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          success: false,
          message: 'Some details need another look.',
          errors: error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: 'Your account wasn’t created. Try again in a moment.',
      },
      { status: 500 }
    );
  }
}
