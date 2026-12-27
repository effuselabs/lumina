import { CredentialsSignin } from 'next-auth';
import { z } from 'zod';

const credentialsSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

/**
 * Sign-in could not be checked: the database, or something else the check
 * depends on, failed. Distinct from wrong credentials so the form can say so.
 *
 * `code` reaches the client — Auth.js puts it in the redirect URL and in
 * `signIn()`'s result — so it names the category, never the underlying error.
 */
export class ServiceUnavailable extends CredentialsSignin {
  override code = 'service_unavailable';
}

/** Too many tries at this account, or from this address, for now. */
export class TooManyAttempts extends CredentialsSignin {
  override code = 'too_many_attempts';
}

/** Compared against when there is no such account; matches no password. */
const NO_ACCOUNT_HASH =
  '$2b$12$w0wD2bcQIzQ9HhXyDyep4.jOrlPmxqQ07mK35DyauYjrfEbxeZS7e';

interface StoredUser {
  id: string;
  email: string;
  name: string | null;
  password: string | null;
  role: string;
  businesses: ReadonlyArray<{ businessId: string }>;
}

export interface CredentialDeps {
  findUserByEmail: (email: string) => Promise<StoredUser | null>;
  verifyPassword: (plain: string, hash: string) => Promise<boolean>;
  /** Count this try before the password is looked at; false when over a limit. */
  takeAttempt: (email: string) => Promise<boolean>;
  /** The password was right: forget the tries. */
  clearAttempts: (email: string) => Promise<void>;
  logError: (message: string, error: unknown) => void;
}

export interface AuthorizedUser {
  id: string;
  email: string;
  name: string | null;
  role: string;
  businessId: string | undefined;
}

/**
 * The Credentials provider's `authorize`, without the NextAuth wiring.
 *
 * Returns null only for what the visitor got wrong — malformed input, an
 * unknown email, a wrong password. Anything else is an outage, and used to be
 * returned as null too: a stopped database produced "Invalid email or
 * password", and the catch block that should have logged it was empty.
 *
 * An unknown email costs the same password check as a known one, so how long
 * the answer takes doesn't say whether the account exists.
 */
export async function authorizeCredentials(
  credentials: unknown,
  deps: CredentialDeps
): Promise<AuthorizedUser | null> {
  const parsed = credentialsSchema.safeParse(credentials);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;

  try {
    if (!(await deps.takeAttempt(email))) throw new TooManyAttempts();

    const user = await deps.findUserByEmail(email);
    const isPasswordValid = await deps.verifyPassword(
      password,
      user?.password ?? NO_ACCOUNT_HASH
    );
    if (!user?.password || !isPasswordValid) return null;
    await deps.clearAttempts(email);

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      businessId: user.businesses[0]?.businessId,
    };
  } catch (error) {
    if (error instanceof TooManyAttempts) throw error;
    deps.logError('Credentials sign-in could not be checked', error);
    throw new ServiceUnavailable();
  }
}
