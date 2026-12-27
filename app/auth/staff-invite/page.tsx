import { FirstLight } from '@/components/brand/first-light';
import { StaffInviteForm } from './staff-invite-form';

export const metadata = {
  title: 'Join your salon | Lumina',
  // The link is a key to the salon: nothing should list it.
  robots: { index: false },
};

export default function StaffInvitePage() {
  return (
    <div className="bg-surface-muted flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <FirstLight
          size={96}
          label="Lumina"
          className="mx-auto -mt-6 mb-1 block"
        />
        <div className="bg-surface rounded-lg p-8 shadow-lg">
          <StaffInviteForm />
        </div>
      </div>
    </div>
  );
}
