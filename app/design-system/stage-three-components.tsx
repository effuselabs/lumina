'use client';

import {
  BottomSheet,
  BottomSheetClose,
  BottomSheetContent,
  BottomSheetDescription,
  BottomSheetHeader,
  BottomSheetTitle,
  BottomSheetTrigger,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
  useCommandShortcut,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { toast, toastUndo } from '@/components/ui/toast';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Calendar,
  ChevronDown,
  Clock,
  Scissors,
  Search,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useState } from 'react';

const REMINDERS = [
  { value: '24h', label: 'A day before' },
  { value: '2h', label: 'Two hours before' },
  { value: 'none', label: 'No reminder' },
] as const;

/** The components stage 3 adds (#156), each in a working state. */
export function StageThreeComponents() {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [view, setView] = useState('week');
  const [cancelled, setCancelled] = useState(false);

  const togglePalette = useCallback(() => setPaletteOpen(open => !open), []);
  useCommandShortcut(togglePalette);

  const runCommand = (label: string) => {
    setPaletteOpen(false);
    toast(label);
  };

  const cancelAppointment = () => {
    setCancelled(true);
    toastUndo({
      message: 'Appointment cancelled',
      onUndo: () => setCancelled(false),
    });
  };

  return (
    <TooltipProvider>
      <section aria-labelledby="stage-three-heading" className="scroll-mt-8">
        <h2
          id="stage-three-heading"
          className="text-ink-strong text-2xl font-semibold"
        >
          Overlays and choices
        </h2>
        <p className="text-ink-soft mt-2 mb-8 max-w-prose">
          What opens over a screen, and the controls for picking one thing from
          a few. Each works by keyboard as well as touch.
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Bottom sheet and popover</CardTitle>
              <CardDescription>
                A sheet rises from the edge and drags closed; a popover holds a
                small form beside its trigger.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <BottomSheet open={sheetOpen} onOpenChange={setSheetOpen}>
                <BottomSheetTrigger asChild>
                  <Button variant="outline">Open sheet</Button>
                </BottomSheetTrigger>
                <BottomSheetContent onDragClose={() => setSheetOpen(false)}>
                  <BottomSheetHeader>
                    <BottomSheetTitle>Add a walk-in</BottomSheetTitle>
                    <BottomSheetDescription>
                      They go to the next free chair.
                    </BottomSheetDescription>
                  </BottomSheetHeader>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="sheet-name">Name</Label>
                      <Input id="sheet-name" autoComplete="off" />
                    </div>
                    <BottomSheetClose asChild>
                      <Button className="w-full">Add to queue</Button>
                    </BottomSheetClose>
                  </div>
                </BottomSheetContent>
              </BottomSheet>

              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" icon={<Clock className="size-4" />}>
                    Buffer time
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="space-y-3"
                  aria-labelledby="buffer-heading"
                >
                  <p id="buffer-heading" className="font-medium">
                    Time after each appointment
                  </p>
                  <div className="space-y-2">
                    <Label htmlFor="buffer-minutes">Minutes</Label>
                    <Input
                      id="buffer-minutes"
                      type="number"
                      inputMode="numeric"
                      defaultValue={10}
                    />
                  </div>
                </PopoverContent>
              </Popover>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tooltip and command palette</CardTitle>
              <CardDescription>
                A tooltip names an icon. The palette opens on ⌘K or Ctrl+K, and
                from its button on a touch screen.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Settings">
                    <Settings className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Settings</TooltipContent>
              </Tooltip>
              <Button
                variant="outline"
                onClick={togglePalette}
                icon={<Search className="size-4" />}
              >
                Search
                <CommandShortcut className="ml-2">⌘K</CommandShortcut>
              </Button>
              <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen}>
                <CommandInput placeholder="Find a page, a client or an action" />
                <CommandList>
                  <CommandEmpty>Nothing matches that.</CommandEmpty>
                  <CommandGroup heading="Go to">
                    <CommandItem onSelect={() => runCommand('Calendar')}>
                      <Calendar />
                      Calendar
                    </CommandItem>
                    <CommandItem onSelect={() => runCommand('Clients')}>
                      <Users />
                      Clients
                    </CommandItem>
                    <CommandItem onSelect={() => runCommand('Services')}>
                      <Scissors />
                      Services
                    </CommandItem>
                  </CommandGroup>
                  <CommandGroup heading="Do">
                    <CommandItem onSelect={() => runCommand('New client')}>
                      <UserPlus />
                      New client
                    </CommandItem>
                  </CommandGroup>
                </CommandList>
              </CommandDialog>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Toggle group and radio group</CardTitle>
              <CardDescription>
                Toggles switch a view in place; radios pick a value in a form.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <ToggleGroup
                type="single"
                value={view}
                onValueChange={next => next && setView(next)}
                aria-label="Calendar view"
              >
                <ToggleGroupItem value="day">Day</ToggleGroupItem>
                <ToggleGroupItem value="week">Week</ToggleGroupItem>
                <ToggleGroupItem value="month">Month</ToggleGroupItem>
              </ToggleGroup>
              <RadioGroup defaultValue="24h" aria-label="Reminder">
                {REMINDERS.map(({ value, label }) => (
                  <div key={value} className="flex items-center gap-2">
                    <RadioGroupItem value={value} id={`reminder-${value}`} />
                    <Label htmlFor={`reminder-${value}`}>{label}</Label>
                  </div>
                ))}
              </RadioGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Collapsible and undo</CardTitle>
              <CardDescription>
                A change happens at once and can be taken back, in place of
                asking first.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Collapsible className="border-line rounded-md border">
                <CollapsibleTrigger className="group text-ink-strong focus-visible:outline-focus flex w-full items-center justify-between rounded-md px-3 py-2 text-sm font-medium focus-visible:outline-2">
                  Cancellation policy
                  <ChevronDown
                    className="text-ink-muted size-4 transition-transform duration-(--duration-fast) group-data-[state=open]:rotate-180"
                    aria-hidden="true"
                  />
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <p className="text-ink-soft px-3 pb-3 text-sm">
                    Cancel up to 24 hours ahead at no charge. Later than that,
                    half the service price is kept.
                  </p>
                </CollapsibleContent>
              </Collapsible>
              <div className="flex items-center justify-between gap-3">
                <p className="text-ink-soft text-sm">
                  Maya, 2:30 PM {cancelled ? '(cancelled)' : 'cut and colour'}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={cancelAppointment}
                  disabled={cancelled}
                >
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </TooltipProvider>
  );
}
