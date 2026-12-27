import { AuthCard } from '@/components/auth/auth-card';
import { ForgotPasswordForm } from './forgot-password-form';

export const metadata = {
  title: 'Forgotten password',
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <AuthCard>
      <ForgotPasswordForm />
    </AuthCard>
  );
}
