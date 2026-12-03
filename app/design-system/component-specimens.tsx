'use client';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { SaveButton } from './live';

/** One row of specimens, named by what it shows. */
function Specimen({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="border-line grid gap-3 border-t py-5 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-6">
      <h3 className="text-ink-muted text-sm font-medium">{name}</h3>
      <div>{children}</div>
    </div>
  );
}

const BADGES = [
  ['default', 'Walk-in'],
  ['secondary', 'New client'],
  ['outline', 'Draft'],
  ['success', 'Paid'],
  ['warning', 'Deposit due'],
  ['destructive', 'No-show'],
  ['info', 'Booked online'],
  ['feature', 'New'],
] as const;

/** Every primitive in its resting state, and the button through a save. */
export function ComponentSpecimens() {
  return (
    <div>
      <Specimen name="Buttons">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <SaveButton />
            <Button variant="secondary">Book again</Button>
            <Button variant="outline">Reschedule</Button>
            <Button variant="ghost">Skip</Button>
            <Button variant="destructive">Cancel booking</Button>
            <Button variant="link">View history</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" size="sm">
              Small
            </Button>
            <Button variant="outline">Default</Button>
            <Button variant="outline" size="lg">
              Large
            </Button>
            <Button variant="outline" size="icon" aria-label="Add a client">
              <Plus className="size-4" />
            </Button>
            <Button variant="outline" disabled>
              Unavailable
            </Button>
          </div>
          <p className="text-ink-soft max-w-prose text-sm">
            Gold is the one primary action on a screen. Press Save changes to
            see the spinner arrive after 150 ms and the check draw when it is
            done.
          </p>
        </div>
      </Specimen>

      <Specimen name="Fields">
        <div className="grid max-w-xl gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="ds-client">Client</Label>
            <Input id="ds-client" autoComplete="off" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ds-phone">Mobile</Label>
            <Input id="ds-phone" type="tel" autoComplete="off" />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="ds-notes">Notes for the stylist</Label>
            <Textarea id="ds-notes" rows={3} />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="ds-reminder" defaultChecked />
            <Label htmlFor="ds-reminder">Send a reminder</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch id="ds-deposits" />
            <Label htmlFor="ds-deposits">Take deposits online</Label>
          </div>
        </div>
      </Specimen>

      <Specimen name="Badges">
        <div className="flex flex-wrap gap-2">
          {BADGES.map(([variant, label]) => (
            <Badge key={variant} variant={variant}>
              {label}
            </Badge>
          ))}
        </div>
      </Specimen>

      <Specimen name="People">
        <div className="flex items-center gap-3">
          <Avatar>
            <AvatarFallback>MC</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback>AL</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback>JS</AvatarFallback>
          </Avatar>
        </div>
      </Specimen>

      <Specimen name="Waiting">
        <div className="max-w-md space-y-5">
          <div className="space-y-2" aria-hidden="true">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-2/5" />
          </div>
          <div className="flex items-center gap-3">
            <Spinner size="sm" aria-label="Loading the calendar" />
            <p className="text-ink-soft text-sm">Loading the calendar</p>
          </div>
          <div className="space-y-2">
            <p className="text-ink-soft text-sm" id="ds-setup">
              Setup, 3 of 5 steps
            </p>
            <Progress value={60} aria-labelledby="ds-setup" />
          </div>
        </div>
      </Specimen>
    </div>
  );
}
