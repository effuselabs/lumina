import { authConfig } from '@/auth.config';
import { authorizeCredentials } from '@/lib/auth/authorize-credentials';
import { isSessionOver } from '@/lib/auth/session-over';
import { prisma } from '@/lib/prisma';
import {
  clearAttempts,
  clientAddress,
  signInLimits,
  takeAttempt,
} from '@/lib/security/attempts';
import bcrypt from 'bcryptjs';
import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';

// Session strategy, pages and callbacks live in auth.config.ts so that
// middleware.ts can consume them without pulling bcryptjs/Prisma into the
// Edge bundle. Only the Node-only Credentials provider is added here.
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,

  callbacks: {
    ...authConfig.callbacks,
    /**
     * A session from before the password changed is over, on every device
     * (#166). Asked here and not in auth.config.ts, because the middleware
     * can't reach the database; every page and route that reads anything asks
     * `auth()` from this file.
     */
    async jwt(params) {
      const token = await authConfig.callbacks.jwt(params);
      if (!token || params.user) return token;
      return (await isSessionOver(token.id, token.signedInAt)) ? null : token;
    },
  },

  // Authentication providers
  providers: [
    Credentials({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      authorize: (credentials, request) =>
        authorizeCredentials(credentials, {
          takeAttempt: email =>
            takeAttempt(signInLimits(email, clientAddress(request.headers))),
          clearAttempts: email =>
            clearAttempts(signInLimits(email, clientAddress(request.headers))),
          findUserByEmail: email =>
            prisma.user.findUnique({
              where: { email },
              select: {
                id: true,
                email: true,
                name: true,
                password: true,
                role: true,
                businesses: {
                  select: { businessId: true, role: true },
                  orderBy: { createdAt: 'asc' }, // The first business is primary
                  take: 1,
                },
              },
            }),
          verifyPassword: (plain, hash) => bcrypt.compare(plain, hash),
          logError: (message, error) =>
            // There is no structured logger yet; Railway captures stderr.
            // eslint-disable-next-line no-console
            console.error(`[auth] ${message}`, error),
        }),
    }),
  ],

  // Enable debug mode in development
  debug: process.env.NODE_ENV === 'development',

  // Events for logging
  events: {
    async signIn({ user: _user, account: _account, profile: _profile }) {
      // Log to monitoring service in production
    },
    async signOut(params) {
      // Log to monitoring service in production
    },
  },
});

// TypeScript module augmentation for NextAuth
declare module 'next-auth' {
  interface Session {
    /** When the password was entered, in ms: which sign-in this is. */
    signedInAt?: number;
    user: {
      id: string;
      email: string;
      name: string | null;
      image?: string | null;
      role: string;
      businessId?: string;
    };
  }

  interface User {
    id: string;
    email: string;
    name: string | null;
    role: string;
    businessId?: string;
  }
}

declare module '@auth/core/jwt' {
  interface JWT {
    id: string;
    email: string;
    name: string | null;
    role: string;
    businessId?: string;
    /** When the password was entered, in ms. Renewing keeps it. */
    signedInAt?: number;
  }
}
