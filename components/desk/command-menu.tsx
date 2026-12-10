'use client';

import { useDevicePreferences } from '@/components/device/device-context';
import { navigationFor } from '@/components/dashboard/navigation';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { CalendarPlus } from 'lucide-react';
import { useRouter } from 'next/navigation';

/**
 * The ⌘K palette in the dashboard: book an appointment, or go to a page. It
 * is Lit, not glass (docs/visual-language.md), and opens from the header's
 * Search button as well as the keyboard, since front desks are touch
 * screens.
 */
export default function CommandMenu({
  businessSlug,
  role,
  open,
  onOpenChange,
  onBook,
}: {
  businessSlug: string;
  role: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBook: () => void;
}) {
  const router = useRouter();
  const { shared } = useDevicePreferences();
  const pages = navigationFor(businessSlug, role, shared);

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Book, or go to a page" />
      <CommandList>
        <CommandEmpty>Nothing matches that.</CommandEmpty>
        <CommandGroup heading="Actions">
          <CommandItem
            value="New appointment book booking phone walk-in"
            onSelect={onBook}
          >
            <CalendarPlus aria-hidden="true" />
            New appointment
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Go to">
          {pages.map(page => (
            <CommandItem
              key={page.id}
              value={page.label}
              onSelect={() => {
                onOpenChange(false);
                router.push(page.href);
              }}
            >
              <page.icon aria-hidden="true" />
              {page.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
