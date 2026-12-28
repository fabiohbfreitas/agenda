import {
  dateOverrideSchema,
  type DateOverrideInput,
  type DateOverrideRecord,
  type Holiday,
} from '@agenda/contracts';
import { Button, Card, Input, Label, Switch } from '@agenda/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from 'react-oidc-context';

import { toApiError } from './lib/api-error';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api';

interface OverridesResponse {
  overrides: DateOverrideRecord[];
  blockBrazilianHolidays: boolean;
  holidays: Holiday[];
}

async function fetchOverrides(accessToken: string): Promise<OverridesResponse> {
  const response = await fetch(`${apiBaseUrl}/me/overrides`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw await toApiError(response, `Failed to load overrides (${response.status})`);
  }
  return (await response.json()) as OverridesResponse;
}

async function toggleBrazilianHolidays(
  accessToken: string,
  blockBrazilianHolidays: boolean,
): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/me`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ blockBrazilianHolidays }),
  });
  if (!response.ok) {
    throw await toApiError(response, `Failed to update holiday setting (${response.status})`);
  }
}

async function upsertOverride(
  accessToken: string,
  input: DateOverrideInput,
): Promise<DateOverrideRecord> {
  const response = await fetch(`${apiBaseUrl}/me/overrides`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    throw await toApiError(response, `Failed to save override (${response.status})`);
  }
  return (await response.json()) as DateOverrideRecord;
}

async function deleteOverride(accessToken: string, id: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/me/overrides/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw await toApiError(response, `Failed to delete override (${response.status})`);
  }
}

export function OverridesPage() {
  const auth = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const accessToken = auth.user?.access_token;

  const [date, setDate] = useState('');
  const [isBlocked, setIsBlocked] = useState(true);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('12:00');
  const [label, setLabel] = useState('');
  const [showHolidays, setShowHolidays] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const overridesQuery = useQuery({
    queryKey: ['overrides'],
    queryFn: () => fetchOverrides(accessToken ?? ''),
    enabled: auth.isAuthenticated && Boolean(accessToken),
    retry: false,
  });

  const holidayMutation = useMutation({
    mutationFn: (enabled: boolean) => toggleBrazilianHolidays(accessToken ?? '', enabled),
    onSuccess: (_data, enabled) => {
      queryClient.setQueryData<OverridesResponse>(['overrides'], (prev) =>
        prev ? { ...prev, blockBrazilianHolidays: enabled } : prev,
      );
      void queryClient.invalidateQueries({ queryKey: ['public-slots'] });
      setSavedNotice(
        enabled ? t('overrides.holidaysBlockedNotice') : t('overrides.holidaysUnblockedNotice'),
      );
    },
    onError: () => {
      setFormError(t('overrides.holidayUpdateError'));
    },
  });

  const upsertMutation = useMutation({
    mutationFn: (input: DateOverrideInput) => upsertOverride(accessToken ?? '', input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['overrides'] });
      void queryClient.invalidateQueries({ queryKey: ['public-slots'] });
      setDate('');
      setLabel('');
      setFormError(null);
      setSavedNotice(t('overrides.savedNotice'));
    },
    onError: () => {
      setFormError(t('overrides.saveError'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteOverride(accessToken ?? '', id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['overrides'] });
      void queryClient.invalidateQueries({ queryKey: ['public-slots'] });
      setSavedNotice(t('overrides.removedNotice'));
    },
    onError: () => {
      setFormError(t('overrides.removeError'));
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSavedNotice(null);

    const payload: DateOverrideInput = {
      date,
      isBlocked,
      startTime: isBlocked ? null : startTime,
      endTime: isBlocked ? null : endTime,
      label: label.trim() || null,
    };

    const parsed = dateOverrideSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? t('overrides.invalidOverride'));
      return;
    }

    setFormError(null);
    upsertMutation.mutate(parsed.data);
  };

  if (auth.isLoading) {
    return <p className="text-sm text-muted-foreground">{t('common.loadingSession')}</p>;
  }

  if (!auth.isAuthenticated || !accessToken) {
    return (
      <Card className="mx-auto max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold tracking-tight">{t('overrides.signInTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('overrides.signInPrompt')}</p>
        <Button onClick={() => void auth.signinRedirect()}>{t('common.signIn')}</Button>
      </Card>
    );
  }

  if (overridesQuery.isPending) {
    return <Card className="h-80 animate-pulse bg-muted/40" />;
  }

  if (overridesQuery.isError) {
    return (
      <Card className="flex items-center gap-2 border-danger/30 bg-danger-muted/50 text-sm text-danger">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t('overrides.loadError')}
      </Card>
    );
  }

  const { overrides, blockBrazilianHolidays, holidays } = overridesQuery.data;
  const currentYear = holidays[0]?.date.slice(0, 4) ?? '';
  const currentYearHolidays = holidays.filter((h) => h.date.startsWith(currentYear));

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t('overrides.title')}</h1>
        <div className="min-h-7">
          {savedNotice && (
            <span
              aria-live="polite"
              className="inline-flex items-center gap-1.5 rounded-full bg-success-muted px-3 py-1 text-xs font-medium text-success"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {savedNotice}
            </span>
          )}
        </div>
      </div>

      {formError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-base border border-danger/30 bg-danger-muted px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      {/* Brazilian national holidays */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight">
              {t('overrides.holidaysTitle')}
            </h2>
            <p className="text-sm text-muted-foreground">{t('overrides.holidaysDescription')}</p>
          </div>
          <div className="flex items-center gap-3">
            <Switch
              id="block-holidays-switch"
              aria-label={t('overrides.holidaysSwitchLabel')}
              checked={blockBrazilianHolidays}
              disabled={holidayMutation.isPending}
              onCheckedChange={(checked) => {
                setSavedNotice(null);
                holidayMutation.mutate(checked);
              }}
            />
            <Label htmlFor="block-holidays-switch" className="text-xs">
              {blockBrazilianHolidays ? t('overrides.blocked') : t('overrides.off')}
            </Label>
          </div>
        </div>

        <Button variant="ghost" size="sm" onClick={() => setShowHolidays((open) => !open)}>
          {showHolidays
            ? t('overrides.hideHolidays', {
                year: currentYear,
                count: currentYearHolidays.length,
              })
            : t('overrides.showHolidays', {
                year: currentYear,
                count: currentYearHolidays.length,
              })}
        </Button>

        {showHolidays && (
          <div className="grid gap-2 border-t border-border pt-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            {currentYearHolidays.map((holiday) => (
              <div
                key={holiday.date}
                className="flex items-center justify-between gap-2 rounded-base bg-muted/50 px-3 py-2"
              >
                <span className="truncate font-medium">{holiday.name}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{holiday.date}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Add / update override */}
      <Card className="space-y-4">
        <h2 className="text-base font-semibold tracking-tight">{t('overrides.addTitle')}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="override-date">{t('overrides.date')}</Label>
              <Input
                id="override-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="override-label">{t('overrides.label')}</Label>
              <Input
                id="override-label"
                placeholder={t('overrides.labelPlaceholder')}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Switch
              id="override-blocked-switch"
              aria-label={t('overrides.blockEntireDay')}
              checked={isBlocked}
              onCheckedChange={setIsBlocked}
            />
            <Label htmlFor="override-blocked-switch">{t('overrides.blockEntireDay')}</Label>
          </div>

          {!isBlocked && (
            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="override-start">{t('overrides.startTime')}</Label>
                <Input
                  id="override-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full sm:w-32"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="override-end">{t('overrides.endTime')}</Label>
                <Input
                  id="override-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full sm:w-32"
                />
              </div>
            </div>
          )}

          <Button type="submit" disabled={upsertMutation.isPending}>
            {upsertMutation.isPending ? t('common.saving') : t('overrides.addButton')}
          </Button>
        </form>
      </Card>

      {/* Existing overrides list */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">{t('overrides.savedTitle')}</h2>
        {overrides.length === 0 ? (
          <Card className="py-10 text-center">
            <p className="text-sm font-medium">{t('overrides.emptyTitle')}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t('overrides.emptyHint')}</p>
          </Card>
        ) : (
          <Card className="divide-y divide-border p-0">
            {overrides.map((override) => (
              <div
                key={override.id}
                className="flex items-start justify-between gap-3 px-4 py-3.5 sm:items-center sm:gap-4 sm:px-5"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium tabular-nums">{override.date}</span>
                    <span
                      className={
                        override.isBlocked
                          ? 'rounded-full bg-danger-muted px-2 py-0.5 text-[11px] font-medium text-danger'
                          : 'rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums'
                      }
                    >
                      {override.isBlocked
                        ? t('overrides.blocked')
                        : `${override.startTime} – ${override.endTime}`}
                    </span>
                  </div>
                  {override.label && (
                    <p className="text-xs text-muted-foreground">{override.label}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('overrides.removeOverride', { date: override.date })}
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate(override.id)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ))}
          </Card>
        )}
      </div>
    </section>
  );
}
