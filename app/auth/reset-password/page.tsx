import { AuthCard } from '@/components/auth/auth-card';
import { ResetPasswordForm } from './reset-password-form';

export const metadata = {
  title: 'Choose a new password',
  // The link is a key to the account: nothing should list it.
  robots: { index: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthCard>
      <ResetPasswordForm />
    </AuthCard>
  );
}
