import type { BookingScope, HostBookingItem } from '@agenda/contracts';
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@agenda/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { formatInTimeZone } from 'date-fns-tz';
import { AlertCircle, Check, Copy, MoreHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from 'react-oidc-context';

import { getDateLocale, normalizeLocale } from './i18n';
import { toApiError } from './lib/api-error';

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

const SCOPES: ReadonlyArray<BookingScope> = ['upcoming', 'past', 'cancelled'];

async function fetchMe(accessToken: string): Promise<MeResponse> {
  const response = await fetch(`${apiBaseUrl}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw await toApiError(response, `Failed to load profile (${response.status})`);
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
    throw await toApiError(response, `Failed to load bookings (${response.status})`);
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
    throw await toApiError(response, `Failed to cancel booking (${response.status})`);
  }
  return (await response.json()) as HostBookingItem;
}

export function DashboardPage() {
  const auth = useAuth();
  const { i18n, t } = useTranslation();
  const queryClient = useQueryClient();
  const accessToken = auth.user?.access_token;
  const dateLocale = getDateLocale(i18n.resolvedLanguage ?? i18n.language);
  const isPtBr = normalizeLocale(i18n.resolvedLanguage ?? i18n.language) === 'pt-BR';
  const dateTimePattern = isPtBr
    ? "EEE, d 'de' MMM 'de' yyyy 'às' HH:mm"
    : "EEE, MMM d, yyyy 'at' HH:mm";
  const shortDateTimePattern = isPtBr ? "EEE, d 'de' MMM 'às' HH:mm" : "EEE, MMM d 'at' HH:mm";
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
      setCancelError(t('dashboard.cancelError'));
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
    return <p className="text-sm text-muted-foreground">{t('common.loadingSession')}</p>;
  }

  if (!auth.isAuthenticated) {
    return (
      <Card className="mx-auto max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold tracking-tight">{t('dashboard.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('dashboard.signInPrompt')}</p>
        <Button onClick={() => void auth.signinRedirect()}>{t('common.signIn')}</Button>
      </Card>
    );
  }

  const hostTimezone = me.data?.timezone ?? 'UTC';

  return (
    <section className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t('dashboard.title')}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {me.isSuccess && (
            <>
              <Button variant="secondary" onClick={() => void handleCopyLink(me.data.username)}>
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-success" aria-hidden="true" />
                    {t('dashboard.copied')}
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    {t('dashboard.copyLink')}
                  </>
                )}
              </Button>
              <Button asChild variant="secondary">
                <Link to="/$username" params={{ username: me.data.username }}>
                  {t('dashboard.viewBookingPage')}
                </Link>
              </Button>
            </>
          )}
          <Button asChild variant="primary">
            <Link to="/app/availability">{t('dashboard.editAvailability')}</Link>
          </Button>
        </div>
      </div>

      {me.isPending && <Card className="h-28 animate-pulse bg-muted/40" />}
      {me.isError && (
        <Card className="border-danger/30 bg-danger-muted/50 text-sm text-danger">
          {t('dashboard.loadProfileError')}
        </Card>
      )}
      {me.isSuccess && (
        <Card className="grid gap-px overflow-hidden bg-border p-0 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0 space-y-1 bg-surface px-4 py-4 sm:px-5">
            <p className="text-xs text-muted-foreground">{t('dashboard.fields.name')}</p>
            <p className="truncate text-sm font-medium">{me.data.name}</p>
          </div>
          <div className="min-w-0 space-y-1 bg-surface px-4 py-4 sm:px-5">
            <p className="text-xs text-muted-foreground">{t('dashboard.fields.username')}</p>
            <p className="truncate text-sm font-medium">/{me.data.username}</p>
          </div>
          <div className="min-w-0 space-y-1 bg-surface px-4 py-4 sm:px-5">
            <p className="text-xs text-muted-foreground">{t('dashboard.fields.timezone')}</p>
            <p className="truncate text-sm font-medium">{me.data.timezone}</p>
          </div>
          <div className="min-w-0 space-y-1 bg-surface px-4 py-4 sm:px-5">
            <p className="text-xs text-muted-foreground">{t('dashboard.fields.slotDuration')}</p>
            <p className="text-sm font-medium tabular-nums">
              {t('common.minutesShort', { count: me.data.slotDurationMin })}
            </p>
          </div>
        </Card>
      )}

      {/* Bookings list */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold tracking-tight">{t('dashboard.bookings')}</h2>
          <div
            role="tablist"
            aria-label={t('dashboard.filterLabel')}
            className="inline-flex rounded-base border border-border bg-muted/60 p-1"
          >
            {SCOPES.map((tabKey) => {
              const active = scope === tabKey;
              return (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setScope(tabKey)}
                  className={
                    active
                      ? 'cursor-pointer rounded-[6px] bg-surface px-3 py-1 text-xs font-medium text-foreground shadow-2xs transition-colors'
                      : 'cursor-pointer rounded-[6px] px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground'
                  }
                >
                  {t(`dashboard.tabs.${tabKey}`)}
                </button>
              );
            })}
          </div>
        </div>

        {bookingsQuery.isPending && <Card className="h-40 animate-pulse bg-muted/40" />}

        {bookingsQuery.isError && (
          <Card className="flex items-center gap-2 border-danger/30 bg-danger-muted/50 text-sm text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t('dashboard.loadBookingsError')}
          </Card>
        )}

        {bookingsQuery.isSuccess && bookingsQuery.data.bookings.length === 0 && (
          <Card className="py-12 text-center">
            <p className="text-sm font-medium">
              {t('dashboard.emptyTitle', {
                scope: t(`dashboard.tabs.${scope}`).toLowerCase(),
              })}
            </p>
            {scope === 'upcoming' && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t('dashboard.emptyUpcomingHint')}
              </p>
            )}
          </Card>
        )}

        {bookingsQuery.isSuccess && bookingsQuery.data.bookings.length > 0 && (
          <Card className="divide-y divide-border p-0">
            {bookingsQuery.data.bookings.map((booking) => (
              <div
                key={booking.id}
                className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium tabular-nums">
                      {formatInTimeZone(new Date(booking.startUtc), hostTimezone, dateTimePattern, {
                        locale: dateLocale,
                      })}
                    </span>
                    {booking.status === 'CANCELLED' && (
                      <span className="rounded-full bg-danger-muted px-2 py-0.5 text-[11px] font-medium text-danger">
                        {t('common.cancelled')}
                      </span>
                    )}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">{booking.guestName}</span>
                    <span className="break-all">{booking.guestEmail}</span>
                  </p>
                  {booking.notes && (
                    <p className="text-xs text-muted-foreground">{booking.notes}</p>
                  )}
                </div>

                {scope === 'upcoming' && booking.status === 'CONFIRMED' && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('dashboard.actionsLabel', {
                          guestName: booking.guestName,
                        })}
                        className="shrink-0 self-start sm:self-center"
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        destructive
                        onSelect={() => {
                          setCancelError(null);
                          setBookingToCancel(booking);
                        }}
                      >
                        {t('dashboard.cancelBooking')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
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
                <DialogTitle>{t('dashboard.cancelDialogTitle')}</DialogTitle>
                <DialogDescription>
                  {t('dashboard.cancelDialogDescription', {
                    guestName: bookingToCancel.guestName,
                    when: formatInTimeZone(
                      new Date(bookingToCancel.startUtc),
                      hostTimezone,
                      shortDateTimePattern,
                      { locale: dateLocale },
                    ),
                  })}
                </DialogDescription>
              </DialogHeader>
              {cancelError && (
                <p className="mt-3 text-sm text-danger" role="alert">
                  {cancelError}
                </p>
              )}
              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="secondary" onClick={() => setBookingToCancel(null)}>
                  {t('dashboard.keepBooking')}
                </Button>
                <Button
                  variant="danger"
                  disabled={cancelMutation.isPending}
                  onClick={() => cancelMutation.mutate(bookingToCancel.id)}
                >
                  {cancelMutation.isPending
                    ? t('dashboard.cancelling')
                    : t('dashboard.confirmCancellation')}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
