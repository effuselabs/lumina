'use client';

import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { MirrorDrawing } from '@/components/illustrations/hairline';
import { DAY_LABELS, WEEK_ORDER } from '@/components/schedule/week-rows';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import type { InvitationSent } from '@/lib/services/staff-invitations';
import type { RosterInvitation } from '@/lib/services/staff-roster';
import type { PayTerms } from '@/lib/staff/pay-terms';
import type { EditableDay } from '@/lib/staff/week-summary';
import { cn } from '@/lib/utils';
import { ChevronRight, UserPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Suspense, lazy, useEffect, useState } from 'react';
import { InvitationLinkDialog } from './invitation-link-dialog';
import { PendingInvitations } from './pending-invitations';

/** Loaded when first wanted: the sheet, and the older forms it still uses. */
const StylistSheet = lazy(() => import('./stylist-sheet'));
const AddStylistSheet = lazy(() => import('./add-stylist-sheet'));
const InviteDialog = lazy(() =>
  import('./staff-invite-dialog').then(module => ({
    default: module.StaffInviteDialog,
  }))
);
const EditDialog = lazy(() =>
  import('./staff-edit-dialog').then(module => ({
    default: module.StaffEditDialog,
  }))
);

export interface StaffRow {
  id: string;
  name: string;
  title: string | null;
  active: boolean;
  /** Sunday first. */
  days: boolean[];
  hours: string;
  services: string[];
  /** For owners and managers only. */
  week: EditableDay[] | null;
  email: string | null;
  pay: string | null;
  /** Has an account, so has a role and can sign in. */
  account: boolean;
  /** For someone with no account: where they've been invited, if they have. */
  signIn: { invitedAt: string | null } | null;
  /** For the owner, about someone they can remove from the team. */
  leaving: { upcoming: number } | null;
  details:
    | (PayTerms & {
        id: string;
        displayName: string;
        title: string | null;
        role: string;
        isActive: boolean;
      })
    | null;
}

/** "Tuesday to Saturday", "Monday, Wednesday and Friday". */
function worksOn(days: boolean[]): string {
  const worked = WEEK_ORDER.filter(day => days[day]);
  if (worked.length === 0) return 'No working days set';
  if (worked.length === 7) return 'Every day';
  const positions = worked.map(day => WEEK_ORDER.indexOf(day));
  const run = positions.every(
    (position, index) => index === 0 || position === positions[index - 1] + 1
  );
  const names = worked.map(day => DAY_LABELS[day]);
  if (run && names.length > 2) return `${names[0]} to ${names.at(-1)}`;
  return names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * The team as a rota (#164): a row a stylist, their week as seven marks in
 * columns that line up down the page, so who's in on which day reads like
 * the sheet pinned by the till. A row opens the stylist.
 */
export function StaffView({
  businessId,
  businessSlug,
  businessName,
  role,
  userName,
  managing,
  today,
  date,
  stylists,
  invitations,
  openStylistId,
}: {
  businessId: string;
  businessSlug: string;
  businessName: string;
  role: string;
  userName: string;
  managing: boolean;
  /** Today at the salon, Sunday = 0. */
  today: number;
  /** The same day, `YYYY-MM-DD`. */
  date: string;
  stylists: StaffRow[];
  invitations: RosterInvitation[];
  /** A stylist to open on arrival, when the palette sent someone here. */
  openStylistId: string | null;
}) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [sheetWanted, setSheetWanted] = useState(false);
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [unsent, setUnsent] = useState<InvitationSent | null>(null);
  const [editing, setEditing] = useState<StaffRow | null>(null);
  const open = stylists.find(stylist => stylist.id === openId) ?? null;

  /** Say what happened to an invitation, and hand over the link if it's theirs to send. */
  const invited = (sent: InvitationSent) => {
    if (sent.delivery === 'emailed') {
      toast.success(`Invitation sent to ${sent.email}`);
    } else {
      setUnsent(sent);
    }
    router.refresh();
  };

  const openStylist = (id: string) => {
    setSheetWanted(true);
    setOpenId(id);
  };

  useEffect(() => {
    if (openStylistId) openStylist(openStylistId);
  }, [openStylistId]);

  return (
    <DashboardLayout
      businessSlug={businessSlug}
      userRole={role}
      userName={userName}
      businessName={businessName}
    >
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-ink-muted text-sm">{businessName}</p>
            <h1 className="font-display text-ink-strong text-3xl leading-tight font-normal">
              Staff
            </h1>
          </div>
          {managing && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setAdding(true)}>
                <UserPlus className="size-4" aria-hidden="true" />
                Add a stylist
              </Button>
              <Button variant="outline" onClick={() => setInviting(true)}>
                Invite a stylist
              </Button>
            </div>
          )}
        </header>

        {stylists.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <MirrorDrawing className="text-ink-strong mb-4" />
            <p className="text-ink-strong font-medium">
              No one on the team yet
            </p>
            <p className="text-ink-soft mt-1 max-w-sm text-sm">
              {managing
                ? 'Add a stylist by name and they’re on the calendar at once. Invite them instead if they’ll sign in themselves.'
                : 'Stylists appear here once the owner adds them.'}
            </p>
          </div>
        ) : (
          <section aria-label="Team">
            {/* The rota's day initials, over the marks' columns. */}
            <div
              aria-hidden="true"
              className="text-ink-muted flex items-end gap-4 px-1 pb-2 text-xs"
            >
              <span className="hidden flex-1 sm:block" />
              <span className="flex gap-1">
                {WEEK_ORDER.map(day => (
                  <span
                    key={day}
                    className={cn(
                      'w-5 text-center',
                      day === today && 'text-ink-gold font-semibold'
                    )}
                  >
                    {DAY_LABELS[day][0]}
                  </span>
                ))}
              </span>
              <span className="hidden w-28 sm:block" />
              <span className="hidden w-4 sm:block" />
            </div>
            <ul className="border-line divide-line divide-y border-y">
              {stylists.map(stylist => (
                <li key={stylist.id} data-stylist={stylist.name}>
                  <button
                    type="button"
                    onClick={() => openStylist(stylist.id)}
                    className={cn(
                      'hover:bg-surface-sunken focus-visible:outline-focus flex w-full flex-wrap items-center gap-x-4 gap-y-2 px-1 py-3 text-left transition-colors duration-(--duration-fast) focus-visible:outline-2 sm:flex-nowrap',
                      !stylist.active && 'opacity-60'
                    )}
                  >
                    <span className="min-w-0 flex-1 basis-full sm:basis-auto">
                      <span className="text-ink-strong block truncate font-medium">
                        {stylist.name}
                      </span>
                      <span className="text-ink-soft block truncate text-sm">
                        {[
                          stylist.active ? stylist.title : 'No longer active',
                          `${stylist.services.length} ${
                            stylist.services.length === 1
                              ? 'service'
                              : 'services'
                          }`,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                    <span className="sr-only">
                      , {worksOn(stylist.days)}, {stylist.hours}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex gap-1"
                      // Sunday first, 1 for a day worked: for tests.
                      data-week={stylist.days
                        .map(day => (day ? 1 : 0))
                        .join('')}
                    >
                      {WEEK_ORDER.map(day => (
                        <span
                          key={day}
                          className={cn(
                            'size-5 rounded-[3px]',
                            stylist.days[day]
                              ? 'bg-ink-strong'
                              : 'border-line border'
                          )}
                        />
                      ))}
                    </span>
                    <span
                      aria-hidden="true"
                      className="text-ink-soft w-28 text-sm tabular-nums"
                    >
                      {stylist.hours}
                    </span>
                    <ChevronRight
                      className="text-ink-muted hidden size-4 sm:block"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <PendingInvitations
          businessId={businessId}
          invitations={invitations}
          onSent={invited}
        />
      </div>

      {sheetWanted && (
        <Suspense fallback={null}>
          <StylistSheet
            businessId={businessId}
            stylist={open}
            timeAway={managing ? { businessSlug, role, today: date } : null}
            onClose={() => setOpenId(null)}
            onInvited={sent => {
              setOpenId(null);
              invited(sent);
            }}
            onEditDetails={stylist => {
              setOpenId(null);
              setEditing(stylist);
            }}
          />
        </Suspense>
      )}
      {adding && (
        <Suspense fallback={null}>
          <AddStylistSheet
            businessId={businessId}
            onClose={() => setAdding(false)}
            onAdded={({ name }) => {
              setAdding(false);
              toast.success(`${name} is on the calendar`);
              router.refresh();
            }}
          />
        </Suspense>
      )}
      {inviting && (
        <Suspense fallback={null}>
          <InviteDialog
            businessId={businessId}
            open={inviting}
            onOpenChange={setInviting}
            onInvited={invited}
          />
        </Suspense>
      )}
      {unsent && (
        <InvitationLinkDialog
          salonName={businessName}
          invitation={unsent}
          onClose={() => setUnsent(null)}
        />
      )}
      {editing?.details && (
        <Suspense fallback={null}>
          <EditDialog
            businessId={businessId}
            // A role is what someone may do when they sign in.
            canChangeRole={role === 'OWNER' && editing.account}
            staff={editing.details}
            open
            onOpenChange={value => !value && setEditing(null)}
            onSuccess={() => {
              setEditing(null);
              router.refresh();
            }}
          />
        </Suspense>
      )}
    </DashboardLayout>
  );
}
