import { DeskProvider } from '@/components/desk/desk-provider';
import { requireBusinessAccess } from '@/lib/auth';
import { dashboardFontVariable } from '../../fonts/display';

/**
 * Every dashboard page has the front desk: the booking sheet and the ⌘K
 * palette (#159), keyed to the business the signed-in person was just proved
 * to belong to. Each page still checks access for itself.
 */
export default async function BusinessLayout(props: {
  children: React.ReactNode;
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await props.params;
  const { business, role } = await requireBusinessAccess(businessSlug);

  return (
    <DeskProvider
      businessId={business.id}
      businessSlug={businessSlug}
      role={role}
    >
      {/* Page headings are Fraunces, preloaded here (app/fonts/display.ts). */}
      <div
        className={`contents ${dashboardFontVariable} [--font-display:var(--font-fraunces),Georgia,serif]`}
      >
        {props.children}
      </div>
    </DeskProvider>
  );
}
