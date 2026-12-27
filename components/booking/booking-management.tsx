'use client';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney } from '@/lib/booking/booking-format';
import { format } from 'date-fns';
import {
  Calendar,
  Clock,
  Edit,
  Mail,
  Phone,
  User,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';

interface BookingData {
  id: string;
  startTime: string;
  endTime: string;
  status: string;
  notes?: string;
  client: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
  };
  staff: {
    name: string;
  };
  service: {
    name: string;
    price: number;
    duration: number;
  };
  business: {
    name: string;
    email?: string;
    phone?: string;
    address?: string;
    currency: string;
  };
}

/** Where the visit stands, in words, and the tint that goes with it. */
const STANDING: Record<string, { said: string; tint: string }> = {
  SCHEDULED: { said: 'Booked', tint: 'bg-tint-info text-ink-info' },
  CONFIRMED: { said: 'Confirmed', tint: 'bg-tint-success text-ink-success' },
  CHECKED_IN: { said: 'Here', tint: 'bg-tint-success text-ink-success' },
  CANCELLED: { said: 'Cancelled', tint: 'bg-tint-error text-ink-error' },
  NO_SHOW: { said: 'No-show', tint: 'bg-surface-sunken text-ink-deep' },
  COMPLETED: { said: 'Done', tint: 'bg-surface-sunken text-ink-deep' },
};

interface BookingManagementProps {
  bookingId: string;
}

export function BookingManagement({ bookingId }: BookingManagementProps) {
  const [booking, setBooking] = useState<BookingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);

  useEffect(() => {
    fetchBooking();
  }, [bookingId]);

  const fetchBooking = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/booking/${bookingId}`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error ||
            'Your booking couldn’t be loaded. Try again in a moment.'
        );
      }

      const data = await response.json();
      setBooking(data.appointment);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Your booking couldn’t be loaded. Try again in a moment.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCancelBooking = async () => {
    try {
      setUpdating(true);
      const response = await fetch(`/api/booking/${bookingId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error ||
            'Your appointment wasn’t cancelled. Try again in a moment.'
        );
      }

      // Refresh booking data
      await fetchBooking();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Your appointment wasn’t cancelled. Try again in a moment.'
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleUpdateNotes = async (notes: string) => {
    try {
      setUpdating(true);
      const response = await fetch(`/api/booking/${bookingId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ notes }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error || 'Your notes weren’t saved. Try again in a moment.'
        );
      }

      // Refresh booking data
      await fetchBooking();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Your notes weren’t saved. Try again in a moment.'
      );
    } finally {
      setUpdating(false);
    }
  };

  const formatPrice = (price: number) =>
    formatMoney(price, booking?.business.currency ?? 'CAD');

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;

    if (hours > 0 && mins > 0) {
      return `${hours}h ${mins}m`;
    } else if (hours > 0) {
      return `${hours}h`;
    } else {
      return `${mins}m`;
    }
  };

  const formatDateTime = (dateTimeString: string) => {
    const date = new Date(dateTimeString);
    return {
      date: format(date, 'EEEE, MMMM d, yyyy'),
      time: format(date, 'h:mm a'),
    };
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-8 w-48 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700" />
            <div className="h-4 w-32 animate-pulse rounded bg-neutral-200 dark:bg-neutral-700" />
          </div>
          <div className="h-6 w-20 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-700" />
        </div>

        {[1, 2, 3].map(i => (
          <Card
            key={i}
            className="animate-pulse border-neutral-200 shadow-xs dark:border-neutral-700"
          >
            <CardHeader>
              <div className="h-6 w-1/2 rounded bg-neutral-200 dark:bg-neutral-700" />
              <div className="h-4 w-1/3 rounded bg-neutral-200 dark:bg-neutral-700" />
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  {[1, 2, 3, 4].map(j => (
                    <div key={j} className="space-y-2">
                      <div className="h-3 w-1/3 rounded bg-neutral-200 dark:bg-neutral-700" />
                      <div className="h-4 w-2/3 rounded bg-neutral-200 dark:bg-neutral-700" />
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl py-8 text-center">
        <p className="text-ink-error mb-4">{error}</p>
        <Button onClick={fetchBooking} variant="outline" size="lg">
          Try again
        </Button>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="mx-auto max-w-2xl py-8 text-center">
        <p className="text-ink-soft">That booking isn’t here any more.</p>
      </div>
    );
  }

  const standing = STANDING[booking.status] ?? STANDING.SCHEDULED;
  const { date, time } = formatDateTime(booking.startTime);
  const endTime = format(new Date(booking.endTime), 'h:mm a');

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-ink-strong text-2xl font-bold">
            {booking.business.name}
          </h2>
          <p className="text-ink-soft">Reference {booking.id}</p>
        </div>
        <Badge className={standing.tint}>{standing.said}</Badge>
      </div>

      {/* Error Message */}
      {error && (
        <div className="border-line-error bg-tint-error rounded-md border p-4">
          <p className="text-ink-error">{error}</p>
        </div>
      )}

      {/* Appointment Details */}
      <Card className="border-neutral-200 shadow-xs dark:border-neutral-700">
        <CardHeader>
          <CardTitle className="text-ink-brand">Appointment</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Label className="text-ink-soft text-sm font-medium">
                Service
              </Label>
              <p className="font-medium">{booking.service.name}</p>
              <div className="mt-1 flex items-center space-x-2">
                <Badge variant="secondary">
                  {formatPrice(booking.service.price)}
                </Badge>
                <Badge
                  variant="outline"
                  className="flex items-center space-x-1"
                >
                  <Clock className="h-3 w-3" />
                  <span>{formatDuration(booking.service.duration)}</span>
                </Badge>
              </div>
            </div>

            <div>
              <Label className="text-ink-soft text-sm font-medium">With</Label>
              <p className="flex items-center space-x-2 font-medium">
                <User className="h-4 w-4" />
                <span>{booking.staff.name}</span>
              </p>
            </div>

            <div>
              <Label className="text-ink-soft text-sm font-medium">Date</Label>
              <p className="flex items-center space-x-2 font-medium">
                <Calendar className="h-4 w-4" />
                <span>{date}</span>
              </p>
            </div>

            <div>
              <Label className="text-ink-soft text-sm font-medium">Time</Label>
              <p className="flex items-center space-x-2 font-medium">
                <Clock className="h-4 w-4" />
                <span>
                  {time} - {endTime}
                </span>
              </p>
            </div>
          </div>

          {booking.notes && (
            <div>
              <Label className="text-ink-soft text-sm font-medium">Notes</Label>
              <p className="text-ink-deep">{booking.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Booked for */}
      <Card className="border-neutral-200 shadow-xs dark:border-neutral-700">
        <CardHeader>
          <CardTitle className="text-ink-brand">Booked for</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label className="text-ink-soft text-sm font-medium">Name</Label>
            <p className="font-medium">
              {booking.client.firstName} {booking.client.lastName}
            </p>
          </div>

          <div>
            <Label className="text-ink-soft text-sm font-medium">Email</Label>
            <p className="flex items-center space-x-2">
              <Mail className="h-4 w-4" />
              <span>{booking.client.email}</span>
            </p>
          </div>

          {booking.client.phone && (
            <div>
              <Label className="text-ink-soft text-sm font-medium">Phone</Label>
              <p className="flex items-center space-x-2">
                <Phone className="h-4 w-4" />
                <span>{booking.client.phone}</span>
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* The salon */}
      <Card className="border-neutral-200 shadow-xs dark:border-neutral-700">
        <CardHeader>
          <CardTitle className="text-ink-brand">The salon</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label className="text-ink-soft text-sm font-medium">Name</Label>
            <p className="font-medium">{booking.business.name}</p>
          </div>

          {booking.business.address && (
            <div>
              <Label className="text-ink-soft text-sm font-medium">
                Address
              </Label>
              <p>{booking.business.address}</p>
            </div>
          )}

          {booking.business.phone && (
            <div>
              <Label className="text-ink-soft text-sm font-medium">Phone</Label>
              <p className="flex items-center space-x-2">
                <Phone className="h-4 w-4" />
                <span>{booking.business.phone}</span>
              </p>
            </div>
          )}

          {booking.business.email && (
            <div>
              <Label className="text-ink-soft text-sm font-medium">Email</Label>
              <p className="flex items-center space-x-2">
                <Mail className="h-4 w-4" />
                <span>{booking.business.email}</span>
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Actions */}
      {booking.status !== 'CANCELLED' && booking.status !== 'COMPLETED' && (
        <Card className="border-neutral-200 shadow-xs dark:border-neutral-700">
          <CardHeader>
            <CardTitle className="text-ink-brand">Change of plans?</CardTitle>
            <CardDescription>
              Add a note, or cancel your appointment.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row">
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    className="flex items-center space-x-2"
                  >
                    <Edit className="h-4 w-4" />
                    <span>Add a note</span>
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add a note</DialogTitle>
                    <DialogDescription>
                      Anything the salon should know before you come in.
                    </DialogDescription>
                  </DialogHeader>
                  <NotesForm
                    initialNotes={booking.notes || ''}
                    onSubmit={handleUpdateNotes}
                    loading={updating}
                  />
                </DialogContent>
              </Dialog>

              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="destructive"
                    className="flex items-center space-x-2"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Cancel appointment</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>
                      Cancel this appointment?
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                      The time opens up for someone else. You can book again if
                      you change your mind.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleCancelBooking}
                      disabled={updating}
                    >
                      {updating ? 'Cancelling…' : 'Cancel appointment'}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

interface NotesFormProps {
  initialNotes: string;
  onSubmit: (notes: string) => void;
  loading: boolean;
}

function NotesForm({ initialNotes, onSubmit, loading }: NotesFormProps) {
  const [notes, setNotes] = useState(initialNotes);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(notes);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="notes">Notes</Label>
        <Textarea
          id="notes"
          value={notes}
          onChange={e => setNotes(e.target.value)}
          rows={4}
        />
      </div>
      <div className="flex justify-end space-x-2">
        <Button type="submit" loading={loading} variant="primary">
          Save note
        </Button>
      </div>
    </form>
  );
}
