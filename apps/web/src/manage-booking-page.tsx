import { groupSlotsByDate, type ManagedBooking, type TimeSlot } from '@agenda/contracts';
import {
  Button,
  Calendar,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@agenda/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { addDays, endOfMonth, format, startOfDay, startOfMonth } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { AlertCircle, CalendarDays, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getDateLocale, normalizeLocale } from './i18n';
import { toApiError } from './lib/api-error';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api';

interface SlotsResponse {
  slots: TimeSlot[];
}

async function fetchManagedBooking(token: string): Promise<ManagedBooking> {
  const response = await fetch(`${apiBaseUrl}/bookings/manage/${encodeURIComponent(token)}`);
  if (response.status === 404) {
    throw new Error('NOT_FOUND');
  }
  if (!response.ok) {
    throw await toApiError(response, `Failed to load booking (${response.status})`);
  }
  return (await response.json()) as ManagedBooking;
}

async function cancelManagedBooking(token: string): Promise<ManagedBooking> {
  const response = await fetch(
    `${apiBaseUrl}/bookings/manage/${encodeURIComponent(token)}/cancel`,
    {
      method: 'POST',
    },
  );
  if (!response.ok) {
    throw await toApiError(response, `Failed to cancel booking (${response.status})`);
  }
  return (await response.json()) as ManagedBooking;
}

async function rescheduleManagedBooking(token: string, startUtc: string): Promise<ManagedBooking> {
  const response = await fetch(
    `${apiBaseUrl}/bookings/manage/${encodeURIComponent(token)}/reschedule`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ startUtc }),
    },
  );
  if (!response.ok) {
    throw await toApiError(response, `Failed to reschedule booking (${response.status})`);
  }
  return (await response.json()) as ManagedBooking;
}

async function fetchSlots(username: string, from: string, to: string): Promise<SlotsResponse> {
  const params = new URLSearchParams({ from, to });
  const response = await fetch(
    `${apiBaseUrl}/public/${encodeURIComponent(username)}/slots?${params.toString()}`,
  );
  if (!response.ok) {
    throw await toApiError(response, `Failed to load slots (${response.status})`);
  }
  return (await response.json()) as SlotsResponse;
}

export function ManageBookingPage({ token }: { token: string }) {
  const { i18n, t } = useTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language);
  const dateLocale = getDateLocale(locale);
  const queryClient = useQueryClient();
  const visitorTimezone = useMemo(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    [],
  );
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(() => startOfDay(new Date()));
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const bookingQuery = useQuery({
    queryKey: ['managed-booking', token],
    queryFn: () => fetchManagedBooking(token),
    retry: false,
  });

  const rangeFrom = format(addDays(startOfMonth(month), -1), 'yyyy-MM-dd');
  const rangeTo = format(addDays(endOfMonth(month), 1), 'yyyy-MM-dd');
  const hostUsername = bookingQuery.data?.host.username;

  const slotsQuery = useQuery({
    queryKey: ['reschedule-slots', hostUsername, rangeFrom, rangeTo],
    queryFn: () => fetchSlots(hostUsername ?? '', rangeFrom, rangeTo),
    enabled: rescheduleOpen && Boolean(hostUsername),
    retry: false,
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelManagedBooking(token),
    onSuccess: (updated) => {
      queryClient.setQueryData(['managed-booking', token], updated);
      void queryClient.invalidateQueries({ queryKey: ['public-slots', updated.host.username] });
      setCancelDialogOpen(false);
      setRescheduleOpen(false);
      setActionError(null);
      setNotice(t('manage.cancelledNotice'));
    },
    onError: () => {
      setActionError(t('manage.cancelError'));
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: (startUtc: string) => rescheduleManagedBooking(token, startUtc),
    onSuccess: (updated) => {
      queryClient.setQueryData(['managed-booking', token], updated);
      void queryClient.invalidateQueries({ queryKey: ['public-slots', updated.host.username] });
      void queryClient.invalidateQueries({ queryKey: ['reschedule-slots', updated.host.username] });
      setRescheduleOpen(false);
      setSelectedSlot(null);
      setActionError(null);
      setNotice(t('manage.rescheduledNotice'));
    },
    onError: () => {
      setActionError(t('manage.rescheduleError'));
      void queryClient.invalidateQueries({ queryKey: ['reschedule-slots', hostUsername] });
    },
  });

  const groupedSlots = useMemo(() => {
    if (!slotsQuery.data) return {};
    return groupSlotsByDate(slotsQuery.data.slots, visitorTimezone);
  }, [slotsQuery.data, visitorTimezone]);

  const selectedKey = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : undefined;
  const daySlots = selectedKey ? (groupedSlots[selectedKey] ?? []) : [];
  const availableDates = useMemo(() => new Set(Object.keys(groupedSlots)), [groupedSlots]);

  if (bookingQuery.isPending) {
    return <Card className="mx-auto h-64 max-w-2xl animate-pulse bg-muted/40" />;
  }

  if (bookingQuery.isError) {
    const isNotFound = bookingQuery.error.message === 'NOT_FOUND';
    return (
      <Card className="mx-auto max-w-md space-y-3 text-center">
        <AlertCircle className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold tracking-tight">
          {isNotFound ? t('manage.notFoundTitle') : t('manage.loadErrorTitle')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isNotFound ? t('manage.notFoundDescription') : t('manage.loadErrorDescription')}
        </p>
      </Card>
    );
  }

  const booking = bookingQuery.data;
  const isConfirmed = booking.status === 'CONFIRMED';
  const whenDate = formatInTimeZone(
    new Date(booking.startUtc),
    visitorTimezone,
    locale === 'pt-BR' ? "EEE, d 'de' MMM 'de' yyyy" : 'EEE, MMM d, yyyy',
    { locale: dateLocale },
  );
  const whenTime = formatInTimeZone(new Date(booking.startUtc), visitorTimezone, 'HH:mm');

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Card className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <span
              className={
                isConfirmed
                  ? 'inline-flex items-center gap-1.5 rounded-full bg-success-muted px-2.5 py-0.5 text-xs font-medium text-success'
                  : 'inline-flex items-center gap-1.5 rounded-full bg-danger-muted px-2.5 py-0.5 text-xs font-medium text-danger'
              }
            >
              {isConfirmed ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isConfirmed ? t('common.confirmed') : t('common.cancelled')}
            </span>
            <h1 className="text-2xl font-semibold tracking-tight">
              {t('manage.title', { name: booking.host.name })}
            </h1>
            <p className="text-sm text-muted-foreground">/{booking.host.username}</p>
          </div>
        </div>

        <div className="grid gap-3 rounded-base border border-border bg-muted/40 p-4 text-sm sm:grid-cols-2">
          <p className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span className="tabular-nums">
              {t('manage.whenFormat', { date: whenDate, time: whenTime })}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">
                {t('common.minutesShort', { count: booking.host.slotDurationMin })}
              </span>
            </span>
            <span>{visitorTimezone.replaceAll('_', ' ')}</span>
          </div>
        </div>

        {booking.notes && (
          <div className="space-y-1 text-sm">
            <p className="font-medium">{t('common.notes')}</p>
            <p className="text-muted-foreground">{booking.notes}</p>
          </div>
        )}

        {notice && (
          <div
            aria-live="polite"
            className="flex items-center gap-2 rounded-base border border-success/30 bg-success-muted px-3.5 py-2.5 text-sm text-success"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-base border border-danger/30 bg-danger-muted px-3.5 py-2.5 text-sm text-danger"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {isConfirmed ? (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setNotice(null);
                  setActionError(null);
                  setRescheduleOpen((open) => !open);
                }}
              >
                {rescheduleOpen ? t('manage.closeReschedule') : t('manage.reschedule')}
              </Button>
              <Button variant="danger" onClick={() => setCancelDialogOpen(true)}>
                {t('manage.cancelBooking')}
              </Button>
            </>
          ) : (
            <Button asChild>
              <Link to="/$username" params={{ username: booking.host.username }}>
                {t('manage.bookNewTime')}
              </Link>
            </Button>
          )}
        </div>
      </Card>

      {isConfirmed && rescheduleOpen && (
        <Card className="space-y-5">
          <h2 className="text-lg font-semibold tracking-tight">{t('manage.chooseNewTime')}</h2>

          <div className="grid gap-6 md:grid-cols-[1fr_200px]">
            <div className="flex items-center justify-center overflow-x-auto md:min-h-[20rem]">
              <Calendar
                mode="single"
                locale={dateLocale}
                month={month}
                onMonthChange={setMonth}
                selected={selectedDate}
                onSelect={(date) => {
                  setSelectedDate(date);
                  setSelectedSlot(null);
                }}
                disabled={(date) =>
                  date < startOfDay(new Date()) ||
                  (slotsQuery.isSuccess && !availableDates.has(format(date, 'yyyy-MM-dd')))
                }
              />
            </div>

            <div className="flex min-h-[10rem] flex-col gap-2 md:min-h-[20rem]">
              <h3 className="text-sm font-semibold">
                {selectedDate
                  ? format(selectedDate, locale === 'pt-BR' ? "EEE, d 'de' MMM" : 'EEE, MMM d', {
                      locale: dateLocale,
                    })
                  : t('manage.selectDate')}
              </h3>
              {slotsQuery.isPending && <div className="h-9 animate-pulse rounded-base bg-muted" />}
              {slotsQuery.isSuccess && daySlots.length === 0 && (
                <p className="text-sm text-muted-foreground">{t('manage.noSlots')}</p>
              )}
              {slotsQuery.isSuccess && daySlots.length > 0 && (
                <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-1">
                  {daySlots.map((slot) => {
                    const isSelected = selectedSlot?.startUtc === slot.startUtc;
                    return (
                      <Button
                        key={slot.startUtc}
                        variant={isSelected ? 'primary' : 'secondary'}
                        aria-pressed={isSelected}
                        className="w-full tabular-nums"
                        onClick={() => setSelectedSlot(slot)}
                      >
                        {formatInTimeZone(new Date(slot.startUtc), visitorTimezone, 'HH:mm')}
                      </Button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              disabled={!selectedSlot || rescheduleMutation.isPending}
              onClick={() => {
                if (selectedSlot) {
                  rescheduleMutation.mutate(selectedSlot.startUtc);
                }
              }}
            >
              {rescheduleMutation.isPending ? t('manage.rescheduling') : t('manage.confirmNewTime')}
            </Button>
          </div>
        </Card>
      )}

      <Dialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('manage.cancelDialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('manage.cancelDialogDescription', {
                name: booking.host.name,
                date: whenDate,
                time: whenTime,
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setCancelDialogOpen(false)}>
              {t('manage.keepBooking')}
            </Button>
            <Button
              variant="danger"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {cancelMutation.isPending ? t('manage.cancelling') : t('manage.confirmCancellation')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
