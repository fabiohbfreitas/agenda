import {
  createBookingSchema,
  groupSlotsByDate,
  type BookingConfirmation,
  type CreateBookingInput,
  type TimeSlot,
} from '@agenda/contracts';
import {
  Button,
  Calendar,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  Textarea,
} from '@agenda/ui';
import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { addDays, endOfMonth, format, startOfDay, startOfMonth } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { getDateLocale, normalizeLocale } from './i18n';
import { toApiError } from './lib/api-error';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api';

interface PublicProfile {
  username: string;
  name: string;
  timezone: string;
  slotDurationMin: number;
}

interface SlotsResponse {
  slots: TimeSlot[];
}

class BookingConflictError extends Error {
  constructor() {
    super('CONFLICT');
  }
}

function getSupportedTimezones(): string[] {
  const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    const all = Intl.supportedValuesOf('timeZone');
    const extras = [detected, 'UTC'].filter((tz) => !all.includes(tz));
    return [...extras, ...all];
  } catch {
    return [detected, 'UTC', 'America/Sao_Paulo', 'America/New_York', 'Europe/London'];
  }
}

async function fetchPublicProfile(username: string): Promise<PublicProfile> {
  const response = await fetch(`${apiBaseUrl}/public/${encodeURIComponent(username)}`);
  if (response.status === 404) {
    throw new Error('NOT_FOUND');
  }
  if (!response.ok) {
    throw await toApiError(response, `Failed to load profile (${response.status})`);
  }
  return (await response.json()) as PublicProfile;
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

async function createBooking(
  username: string,
  input: CreateBookingInput,
): Promise<BookingConfirmation> {
  const response = await fetch(`${apiBaseUrl}/public/${encodeURIComponent(username)}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (response.status === 409) {
    throw new BookingConflictError();
  }
  if (!response.ok) {
    throw await toApiError(response, `Failed to book slot (${response.status})`);
  }
  return (await response.json()) as BookingConfirmation;
}

function BookingDialogForm({
  profile,
  slot,
  visitorTimezone,
  slotTaken,
  onChooseAnother,
  onConfirmed,
  onConflict,
}: {
  profile: PublicProfile;
  slot: TimeSlot;
  visitorTimezone: string;
  slotTaken: boolean;
  onChooseAnother: () => void;
  onConfirmed: (confirmation: BookingConfirmation) => void;
  onConflict: () => void;
}) {
  const { i18n, t } = useTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language);
  const dateLocale = getDateLocale(locale);
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: CreateBookingInput) => createBooking(profile.username, input),
    onSuccess: (confirmation) => {
      setFormError(null);
      onConfirmed(confirmation);
    },
    onError: (error) => {
      if (error instanceof BookingConflictError) {
        setFormError(t('booking.slotTakenWarning'));
        onConflict();
      } else {
        setFormError(t('booking.submitError'));
      }
    },
  });

  const form = useForm({
    defaultValues: {
      guestName: '',
      guestEmail: '',
      notes: '',
    },
    onSubmit: async ({ value }) => {
      const payload = {
        startUtc: slot.startUtc,
        guestName: value.guestName,
        guestEmail: value.guestEmail,
        locale,
        ...(value.notes.trim() ? { notes: value.notes } : {}),
      };
      const parsed = createBookingSchema.safeParse(payload);
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? t('booking.submitError'));
        return;
      }
      setFormError(null);
      await mutation.mutateAsync(parsed.data);
    },
  });

  const formattedDate = formatInTimeZone(
    new Date(slot.startUtc),
    visitorTimezone,
    locale === 'pt-BR' ? "EEE, d 'de' MMM 'de' yyyy" : 'EEE, MMM d, yyyy',
    { locale: dateLocale },
  );
  const formattedTime = formatInTimeZone(new Date(slot.startUtc), visitorTimezone, 'HH:mm');

  return (
    <form
      className="mt-4 space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <div className="flex flex-col gap-1 rounded-base border border-border bg-muted/50 px-3.5 py-2.5 text-sm">
        <p className="font-medium tabular-nums">
          {formattedDate}, {formattedTime}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {t('common.minutesShort', { count: profile.slotDurationMin })}
          </span>
          <span>{visitorTimezone.replaceAll('_', ' ')}</span>
        </div>
      </div>

      {slotTaken && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-base border border-danger/30 bg-danger-muted px-3 py-2.5 text-sm text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t('booking.slotTakenWarning')}</span>
        </div>
      )}

      {!slotTaken && formError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-base border border-danger/30 bg-danger-muted px-3 py-2.5 text-sm text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <form.Field name="guestName">
        {(field) => (
          <div className="space-y-1.5">
            <Label htmlFor="guest-name">{t('booking.name')}</Label>
            <Input
              id="guest-name"
              placeholder={t('booking.namePlaceholder')}
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              disabled={slotTaken}
              required
            />
          </div>
        )}
      </form.Field>

      <form.Field name="guestEmail">
        {(field) => (
          <div className="space-y-1.5">
            <Label htmlFor="guest-email">{t('booking.email')}</Label>
            <Input
              id="guest-email"
              type="email"
              placeholder={t('booking.emailPlaceholder')}
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              disabled={slotTaken}
              required
            />
          </div>
        )}
      </form.Field>

      <form.Field name="notes">
        {(field) => (
          <div className="space-y-1.5">
            <Label htmlFor="guest-notes">{t('booking.notesLabel')}</Label>
            <Textarea
              id="guest-notes"
              placeholder={t('booking.notesPlaceholder')}
              value={field.state.value}
              onChange={(e) => field.handleChange(e.target.value)}
              disabled={slotTaken}
            />
          </div>
        )}
      </form.Field>

      {slotTaken ? (
        <Button type="button" variant="secondary" className="w-full" onClick={onChooseAnother}>
          {t('booking.chooseAnotherTime')}
        </Button>
      ) : (
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? t('booking.confirming') : t('booking.confirmBooking')}
        </Button>
      )}
    </form>
  );
}

export function BookingPage({ username }: { username: string }) {
  const { i18n, t } = useTranslation();
  const locale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language);
  const dateLocale = getDateLocale(locale);
  const queryClient = useQueryClient();
  const timezones = useMemo(() => getSupportedTimezones(), []);
  const [visitorTimezone, setVisitorTimezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(() => startOfDay(new Date()));
  const [selectedSlot, setSelectedSlot] = useState<TimeSlot | null>(null);
  const [selectedSlotTaken, setSelectedSlotTaken] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [liveNotice, setLiveNotice] = useState(false);

  const selectedSlotRef = useRef<TimeSlot | null>(selectedSlot);
  const confirmationRef = useRef<BookingConfirmation | null>(confirmation);

  useEffect(() => {
    selectedSlotRef.current = selectedSlot;
    confirmationRef.current = confirmation;
  }, [selectedSlot, confirmation]);

  const rangeFrom = format(addDays(startOfMonth(month), -1), 'yyyy-MM-dd');
  const rangeTo = format(addDays(endOfMonth(month), 1), 'yyyy-MM-dd');

  const profileQuery = useQuery({
    queryKey: ['public-profile', username],
    queryFn: () => fetchPublicProfile(username),
    retry: false,
  });

  useEffect(() => {
    if (!profileQuery.isSuccess) return;
    const source = new EventSource(
      `${apiBaseUrl}/public/${encodeURIComponent(username)}/slots/stream`,
    );
    let timeoutId: number | undefined;

    const handleSlotTaken = (event: MessageEvent<string>) => {
      void queryClient.invalidateQueries({ queryKey: ['public-slots', username] });
      setLiveNotice(true);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => setLiveNotice(false), 4000);

      try {
        const data = JSON.parse(event.data) as { startUtc?: string };
        if (
          data.startUtc &&
          selectedSlotRef.current?.startUtc === data.startUtc &&
          !confirmationRef.current
        ) {
          setSelectedSlotTaken(true);
        }
      } catch {
        // Ignore malformed SSE payloads.
      }
    };

    const handleSlotReleased = (event: MessageEvent<string>) => {
      void queryClient.invalidateQueries({ queryKey: ['public-slots', username] });
      setLiveNotice(true);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => setLiveNotice(false), 4000);

      try {
        const data = JSON.parse(event.data) as { startUtc?: string };
        if (data.startUtc && selectedSlotRef.current?.startUtc === data.startUtc) {
          setSelectedSlotTaken(false);
        }
      } catch {
        // Ignore malformed SSE payloads.
      }
    };

    const handleAvailabilityChanged = () => {
      void queryClient.invalidateQueries({ queryKey: ['public-slots', username] });
      setLiveNotice(true);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => setLiveNotice(false), 4000);

      const openSlot = selectedSlotRef.current;
      if (!openSlot || confirmationRef.current) return;

      const dayStart = format(addDays(new Date(openSlot.startUtc), -1), 'yyyy-MM-dd');
      const dayEnd = format(addDays(new Date(openSlot.startUtc), 1), 'yyyy-MM-dd');
      void fetchSlots(username, dayStart, dayEnd)
        .then((fresh) => {
          const stillAvailable = fresh.slots.some((s) => s.startUtc === openSlot.startUtc);
          if (selectedSlotRef.current?.startUtc === openSlot.startUtc && !confirmationRef.current) {
            setSelectedSlotTaken(!stillAvailable);
          }
        })
        .catch(() => {
          // Ignore transient network errors; submit still validates server-side.
        });
    };

    source.addEventListener('slot.taken', handleSlotTaken);
    source.addEventListener('slot.released', handleSlotReleased);
    source.addEventListener('availability.changed', handleAvailabilityChanged);

    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      source.close();
    };
  }, [profileQuery.isSuccess, queryClient, username]);

  const slotsQuery = useQuery({
    queryKey: ['public-slots', username, rangeFrom, rangeTo],
    queryFn: () => fetchSlots(username, rangeFrom, rangeTo),
    enabled: profileQuery.isSuccess,
    retry: false,
  });

  const groupedSlots = useMemo(() => {
    if (!slotsQuery.data) return {};
    return groupSlotsByDate(slotsQuery.data.slots, visitorTimezone);
  }, [slotsQuery.data, visitorTimezone]);

  const selectedKey = selectedDate ? format(selectedDate, 'yyyy-MM-dd') : undefined;
  const daySlots = selectedKey ? (groupedSlots[selectedKey] ?? []) : [];
  const availableDates = useMemo(() => new Set(Object.keys(groupedSlots)), [groupedSlots]);

  const handleCloseDialog = (open: boolean) => {
    if (!open) {
      setSelectedSlot(null);
      setSelectedSlotTaken(false);
      setConfirmation(null);
    }
  };

  if (profileQuery.isPending) {
    return <Card className="h-[26rem] animate-pulse bg-muted/40" />;
  }

  if (profileQuery.isError) {
    const isNotFound = profileQuery.error.message === 'NOT_FOUND';
    return (
      <Card className="mx-auto max-w-md space-y-3 text-center">
        <AlertCircle className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold tracking-tight">
          {isNotFound ? t('booking.notFoundTitle') : t('booking.loadProfileError')}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isNotFound ? t('booking.notFoundDescription', { username }) : t('common.tryAgain')}
        </p>
      </Card>
    );
  }

  const profile = profileQuery.data;
  const initial = (profile.name[0] ?? profile.username[0] ?? '?').toUpperCase();

  return (
    <>
      <Card className="overflow-hidden p-0">
        <div className="grid divide-y divide-border lg:grid-cols-[260px_1fr_240px] lg:divide-x lg:divide-y-0">
          {/* Host info */}
          <aside className="flex flex-col gap-5 p-5 sm:p-6">
            <div className="space-y-3">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {initial}
              </div>
              <div>
                <p className="text-sm font-medium text-muted-foreground">/{profile.username}</p>
                <h1 className="text-xl font-semibold tracking-tight">{profile.name}</h1>
              </div>
            </div>

            <div className="space-y-2 text-sm text-muted-foreground">
              <p className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  {t('booking.durationLabel', { count: profile.slotDurationMin })}
                </span>
              </p>
            </div>

            <div className="mt-auto space-y-1.5 pt-2 lg:pt-4">
              <Label htmlFor="visitor-timezone" className="text-xs">
                {t('common.timezone')}
              </Label>
              <Select
                id="visitor-timezone"
                value={visitorTimezone}
                onChange={(event) => setVisitorTimezone(event.target.value)}
                className="text-xs"
              >
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz.replaceAll('_', ' ')}
                  </option>
                ))}
              </Select>
            </div>
          </aside>

          {/* Calendar */}
          <div className="flex items-center justify-center overflow-x-auto p-4 sm:p-6 lg:min-h-[22rem]">
            <Calendar
              mode="single"
              locale={dateLocale}
              month={month}
              onMonthChange={setMonth}
              selected={selectedDate}
              onSelect={setSelectedDate}
              disabled={(date) =>
                date < startOfDay(new Date()) ||
                (slotsQuery.isSuccess && !availableDates.has(format(date, 'yyyy-MM-dd')))
              }
            />
          </div>

          {/* Time slots */}
          <div className="flex min-h-[10rem] flex-col gap-3 p-5 sm:p-6 lg:min-h-[22rem]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                {selectedDate
                  ? format(selectedDate, locale === 'pt-BR' ? "EEE, d 'de' MMM" : 'EEE, MMM d', {
                      locale: dateLocale,
                    })
                  : t('booking.selectDate')}
              </h2>
              <span aria-live="polite" className="text-[11px] font-medium text-muted-foreground">
                {liveNotice ? t('booking.availabilityUpdated') : ''}
              </span>
            </div>

            {slotsQuery.isPending && (
              <div className="space-y-2">
                <div className="h-9 animate-pulse rounded-base bg-muted" />
                <div className="h-9 animate-pulse rounded-base bg-muted" />
                <div className="h-9 animate-pulse rounded-base bg-muted" />
              </div>
            )}

            {slotsQuery.isError && (
              <p className="text-sm text-danger">{t('booking.loadSlotsError')}</p>
            )}

            {slotsQuery.isSuccess && daySlots.length === 0 && (
              <p className="text-sm text-muted-foreground">{t('booking.noSlots')}</p>
            )}

            {slotsQuery.isSuccess && daySlots.length > 0 && (
              <div className="grid max-h-80 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-1">
                {daySlots.map((slot) => {
                  const isSelected = selectedSlot?.startUtc === slot.startUtc;
                  return (
                    <Button
                      key={slot.startUtc}
                      variant={isSelected ? 'primary' : 'secondary'}
                      aria-pressed={isSelected}
                      className="w-full tabular-nums"
                      onClick={() => {
                        setConfirmation(null);
                        setSelectedSlotTaken(false);
                        setSelectedSlot(slot);
                      }}
                    >
                      {formatInTimeZone(new Date(slot.startUtc), visitorTimezone, 'HH:mm')}
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Card>

      <Dialog open={selectedSlot !== null} onOpenChange={handleCloseDialog}>
        <DialogContent>
          {confirmation ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-success-muted text-success">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <DialogHeader className="pr-0">
                <DialogTitle>{t('booking.confirmedTitle')}</DialogTitle>
                <DialogDescription>
                  {t('booking.confirmedDescription', {
                    name: profile.name,
                    when: formatInTimeZone(
                      new Date(confirmation.startUtc),
                      visitorTimezone,
                      locale === 'pt-BR' ? "EEE, d 'de' MMM 'às' HH:mm" : "EEE, MMM d 'at' HH:mm",
                      { locale: dateLocale },
                    ),
                    timezone: visitorTimezone.replaceAll('_', ' '),
                  })}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-2">
                <Button asChild variant="secondary" className="w-full">
                  <Link to="/booking/$token" params={{ token: confirmation.manageToken }}>
                    {t('booking.manageBooking')}
                  </Link>
                </Button>
                <Button className="w-full" onClick={() => handleCloseDialog(false)}>
                  {t('common.done')}
                </Button>
              </div>
            </div>
          ) : (
            selectedSlot && (
              <>
                <DialogHeader>
                  <DialogTitle>{t('booking.dialogTitle', { name: profile.name })}</DialogTitle>
                </DialogHeader>
                <BookingDialogForm
                  profile={profile}
                  slot={selectedSlot}
                  visitorTimezone={visitorTimezone}
                  slotTaken={selectedSlotTaken}
                  onChooseAnother={() => handleCloseDialog(false)}
                  onConfirmed={(result) => {
                    setConfirmation(result);
                    void queryClient.invalidateQueries({ queryKey: ['public-slots', username] });
                  }}
                  onConflict={() => {
                    setSelectedSlotTaken(true);
                    void queryClient.invalidateQueries({ queryKey: ['public-slots', username] });
                  }}
                />
              </>
            )
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
