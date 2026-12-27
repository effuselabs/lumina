import { AuthCard } from '@/components/auth/auth-card';
import { StaffInviteForm } from './staff-invite-form';

export const metadata = {
  title: 'Join your salon',
  // The link is a key to the salon: nothing should list it.
  robots: { index: false },
};

export default function StaffInvitePage() {
  return (
    <AuthCard>
      <StaffInviteForm />
    </AuthCard>
  );
}
