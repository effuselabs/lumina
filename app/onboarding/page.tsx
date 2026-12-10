import { auth } from '@/auth';
import { displayFontVariable } from '@/app/fonts/display';
import { OnboardingFlow } from '@/components/onboarding/onboarding-flow';
import { redirect } from 'next/navigation';

export const metadata = {
  title: 'Set up your salon | Lumina',
};

/**
 * Setting up a salon, straight after sign-up. Sign-up passes the salon's
 * name along (`?salon=`), so the first question starts answered.
 */
export default async function OnboardingPage(props: {
  searchParams: Promise<{ salon?: string | string[] }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect('/auth/signin?callbackUrl=/onboarding');

  const { salon } = await props.searchParams;
  const name = typeof salon === 'string' ? salon.slice(0, 255) : '';
  // Each question is a Fraunces heading from the first paint, so the face
  // is preloaded here as the dashboard does it (app/fonts/display.ts).
  return (
    <div
      className={`${displayFontVariable} [--font-display:var(--font-fraunces),Georgia,serif]`}
    >
      <OnboardingFlow salonName={name} />
    </div>
  );
}
