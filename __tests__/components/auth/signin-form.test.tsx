import { SignInForm } from '@/components/auth/signin-form';
import { hardNavigate } from '@/lib/navigation/hard-navigate';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { signIn, useSession } from 'next-auth/react';

/**
 * Signing in sent the browser to /dashboard twice: once from the submit
 * handler, and again from the "already signed in" effect when the same
 * sign-in refreshed the session. The second navigation cancels the first —
 * WebKit reports "Navigation canceled by policy check" — and the user loads
 * the dashboard twice.
 */

jest.mock('next-auth/react', () => ({
  signIn: jest.fn(),
  useSession: jest.fn(),
}));
jest.mock('@/lib/navigation/hard-navigate', () => ({
  hardNavigate: jest.fn(),
}));

const session = (status: 'authenticated' | 'unauthenticated') =>
  status === 'authenticated'
    ? { data: { user: { id: 'owner' }, expires: '' }, status }
    : { data: null, status };

describe('SignInForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest
      .mocked(useSession)
      .mockReturnValue(
        session('unauthenticated') as ReturnType<typeof useSession>
      );
  });

  it('goes to the dashboard once when signing in also refreshes the session', async () => {
    jest.mocked(signIn).mockImplementation(async () => {
      // The session refresh lands before signIn resolves.
      jest
        .mocked(useSession)
        .mockReturnValue(
          session('authenticated') as ReturnType<typeof useSession>
        );
      return {
        ok: true,
        error: undefined,
        status: 200,
        url: null,
        code: undefined,
      };
    });
    const { rerender } = render(<SignInForm />);

    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'owner@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'demo123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));
    await waitFor(() => expect(hardNavigate).toHaveBeenCalled());
    rerender(<SignInForm />);

    expect(hardNavigate).toHaveBeenCalledTimes(1);
    expect(hardNavigate).toHaveBeenCalledWith('/dashboard');
  });

  it('sends someone already signed in to the dashboard', () => {
    jest
      .mocked(useSession)
      .mockReturnValue(
        session('authenticated') as ReturnType<typeof useSession>
      );

    render(<SignInForm />);

    expect(hardNavigate).toHaveBeenCalledTimes(1);
  });

  it('reads each error out with its field, and starts at the first', () => {
    render(<SignInForm />);

    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    const email = screen.getByLabelText(/email/i);
    expect(email).toHaveFocus();
    expect(email).toHaveAccessibleDescription(/enter your email/i);
    expect(screen.getByLabelText(/^password$/i)).toHaveAccessibleDescription(
      /enter your password/i
    );
    expect(signIn).not.toHaveBeenCalled();
  });

  it('goes back to the password when the sign-in is refused', async () => {
    jest.mocked(signIn).mockResolvedValue({
      ok: false,
      error: 'CredentialsSignin',
      status: 401,
      url: null,
      code: 'credentials',
    });
    render(<SignInForm />);
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'owner@example.com' },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: 'wrong' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/don't match/);
    expect(screen.getByLabelText(/^password$/i)).toHaveFocus();
  });

  it('tells a password manager what each field is, and names the eye', () => {
    render(<SignInForm />);

    expect(screen.getByLabelText(/email/i)).toHaveAttribute(
      'autocomplete',
      'username'
    );
    const password = screen.getByLabelText(/^password$/i);
    expect(password).toHaveAttribute('autocomplete', 'current-password');

    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });
});
