import type { BookingScope, HostBookingItem } from '@agenda/contracts';
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@agenda/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { formatInTimeZone } from 'date-fns-tz';
import { AlertCircle, CalendarDays, Check, Clock, Copy, Globe, Mail, User } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from 'react-oidc-context';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api';

interface MeResponse {
  id: string;
  username: string;
  name: string;
  email: string;
  timezone: string;
  slotDurationMin: number;
}

interface BookingsListResponse {
  bookings: HostBookingItem[];
}

const SCOPES: ReadonlyArray<{ key: BookingScope; label: string }> = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
  { key: 'cancelled', label: 'Cancelled' },
];

async function fetchMe(accessToken: string): Promise<MeResponse> {
  const response = await fetch(`${apiBaseUrl}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Failed to load profile (${response.status})`);
  }
  return (await response.json()) as MeResponse;
}

async function fetchHostBookings(
  accessToken: string,
  scope: BookingScope,
): Promise<BookingsListResponse> {
  const response = await fetch(`${apiBaseUrl}/me/bookings?scope=${scope}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Failed to load bookings (${response.status})`);
  }
  return (await response.json()) as BookingsListResponse;
}

async function cancelHostBooking(accessToken: string, bookingId: string): Promise<HostBookingItem> {
  const response = await fetch(
    `${apiBaseUrl}/me/bookings/${encodeURIComponent(bookingId)}/cancel`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to cancel booking (${response.status})`);
  }
  return (await response.json()) as HostBookingItem;
}

export function DashboardPage() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  const accessToken = auth.user?.access_token;
  const [scope, setScope] = useState<BookingScope>('upcoming');
  const [copied, setCopied] = useState(false);
  const [bookingToCancel, setBookingToCancel] = useState<HostBookingItem | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => fetchMe(accessToken ?? ''),
    enabled: auth.isAuthenticated && Boolean(accessToken),
    retry: false,
  });

  const bookingsQuery = useQuery({
    queryKey: ['host-bookings', scope],
    queryFn: () => fetchHostBookings(accessToken ?? '', scope),
    enabled: auth.isAuthenticated && Boolean(accessToken),
    retry: false,
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => cancelHostBooking(accessToken ?? '', bookingId),
    onSuccess: () => {
      setCancelError(null);
      setBookingToCancel(null);
      void queryClient.invalidateQueries({ queryKey: ['host-bookings'] });
      if (me.data) {
        void queryClient.invalidateQueries({ queryKey: ['public-slots', me.data.username] });
      }
    },
    onError: () => {
      setCancelError('Could not cancel this booking. Please try again.');
    },
  });

  const handleCopyLink = async (username: string) => {
    const url = `${window.location.origin}/${username}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (auth.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading session...</p>;
  }

  if (!auth.isAuthenticated) {
    return (
      <Card className="mx-auto max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">Sign in to manage your scheduling profile.</p>
        <Button onClick={() => void auth.signinRedirect()}>Sign in</Button>
      </Card>
    );
  }

  const hostTimezone = me.data?.timezone ?? 'UTC';

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Your scheduling profile and incoming bookings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {me.isSuccess && (
            <>
              <Button variant="secondary" onClick={() => void handleCopyLink(me.data.username)}>
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-success" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copy link
                  </>
                )}
              </Button>
              <Button asChild variant="secondary">
                <Link to="/$username" params={{ username: me.data.username }}>
                  View booking page
                </Link>
              </Button>
            </>
          )}
          <Button asChild variant="primary">
            <Link to="/app/availability">Edit availability</Link>
          </Button>
        </div>
      </div>

      {me.isPending && <Card className="h-28 animate-pulse bg-muted/40" />}
      {me.isError && (
        <Card className="border-danger/30 bg-danger-muted/50 text-sm text-danger">
          Could not load your profile. Please try again.
        </Card>
      )}
      {me.isSuccess && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="space-y-1 p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Name
            </div>
            <p className="text-base font-medium">{me.data.name}</p>
          </Card>
          <Card className="space-y-1 p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              Username
            </div>
            <p className="text-base font-medium">/{me.data.username}</p>
          </Card>
          <Card className="space-y-1 p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              Timezone
            </div>
            <p className="text-base font-medium">{me.data.timezone}</p>
          </Card>
          <Card className="space-y-1 p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Slot duration
            </div>
            <p className="text-base font-medium tabular-nums">{me.data.slotDurationMin} min</p>
          </Card>
        </div>
      )}

      {/* Bookings list */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold tracking-tight">Bookings</h2>
          <div
            role="tablist"
            aria-label="Filter bookings"
            className="inline-flex rounded-base border border-border bg-muted/60 p-1"
          >
            {SCOPES.map((tab) => {
              const active = scope === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setScope(tab.key)}
                  className={
                    active
                      ? 'cursor-pointer rounded-[6px] bg-surface px-3 py-1 text-xs font-medium text-foreground shadow-2xs transition-colors'
                      : 'cursor-pointer rounded-[6px] px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground'
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {bookingsQuery.isPending && <Card className="h-40 animate-pulse bg-muted/40" />}

        {bookingsQuery.isError && (
          <Card className="flex items-center gap-2 border-danger/30 bg-danger-muted/50 text-sm text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Could not load bookings. Please try again.
          </Card>
        )}

        {bookingsQuery.isSuccess && bookingsQuery.data.bookings.length === 0 && (
          <Card className="py-12 text-center">
            <CalendarDays className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium">No {scope} bookings</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {scope === 'upcoming'
                ? 'Share your booking link to start receiving appointments.'
                : `You have no ${scope} bookings yet.`}
            </p>
          </Card>
        )}

        {bookingsQuery.isSuccess && bookingsQuery.data.bookings.length > 0 && (
          <Card className="divide-y divide-border p-0">
            {bookingsQuery.data.bookings.map((booking) => (
              <div
                key={booking.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium tabular-nums">
                      {formatInTimeZone(
                        new Date(booking.startUtc),
                        hostTimezone,
                        "EEE, MMM d, yyyy 'at' HH:mm",
                      )}
                    </span>
                    <span
                      className={
                        booking.status === 'CONFIRMED'
                          ? 'rounded-full bg-success-muted px-2 py-0.5 text-[11px] font-medium text-success'
                          : 'rounded-full bg-danger-muted px-2 py-0.5 text-[11px] font-medium text-danger'
                      }
                    >
                      {booking.status === 'CONFIRMED' ? 'Confirmed' : 'Cancelled'}
                    </span>
                  </div>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">{booking.guestName}</span>
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      {booking.guestEmail}
                    </span>
                  </p>
                  {booking.notes && (
                    <p className="text-xs text-muted-foreground">{booking.notes}</p>
                  )}
                </div>

                {scope === 'upcoming' && booking.status === 'CONFIRMED' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setCancelError(null);
                      setBookingToCancel(booking);
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            ))}
          </Card>
        )}
      </div>

      <Dialog
        open={bookingToCancel !== null}
        onOpenChange={(open) => {
          if (!open) {
            setBookingToCancel(null);
            setCancelError(null);
          }
        }}
      >
        <DialogContent>
          {bookingToCancel && (
            <>
              <DialogHeader>
                <DialogTitle>Cancel booking?</DialogTitle>
                <DialogDescription>
                  Cancel the meeting with {bookingToCancel.guestName} on{' '}
                  {formatInTimeZone(
                    new Date(bookingToCancel.startUtc),
                    hostTimezone,
                    "EEE, MMM d 'at' HH:mm",
                  )}
                  ? Both of you will receive a cancellation email.
                </DialogDescription>
              </DialogHeader>
              {cancelError && (
                <p className="mt-3 text-sm text-danger" role="alert">
                  {cancelError}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setBookingToCancel(null)}>
                  Keep booking
                </Button>
                <Button
                  variant="danger"
                  disabled={cancelMutation.isPending}
                  onClick={() => cancelMutation.mutate(bookingToCancel.id)}
                >
                  {cancelMutation.isPending ? 'Cancelling...' : 'Confirm cancellation'}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
