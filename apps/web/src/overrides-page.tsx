import {
  dateOverrideSchema,
  type DateOverrideInput,
  type DateOverrideRecord,
  type Holiday,
} from '@agenda/contracts';
import { Button, Card, Input, Label, Switch } from '@agenda/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CalendarOff, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from 'react-oidc-context';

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
    throw new Error(`Failed to load overrides (${response.status})`);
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
    throw new Error(`Failed to update holiday setting (${response.status})`);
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
    throw new Error(`Failed to save override (${response.status})`);
  }
  return (await response.json()) as DateOverrideRecord;
}

async function deleteOverride(accessToken: string, id: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/me/overrides/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Failed to delete override (${response.status})`);
  }
}

export function OverridesPage() {
  const auth = useAuth();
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
      setSavedNotice(enabled ? 'National holidays blocked.' : 'National holidays unblocked.');
    },
    onError: () => {
      setFormError('Could not update holiday setting. Please try again.');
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
      setSavedNotice('Override saved.');
    },
    onError: () => {
      setFormError('Could not save override. Please try again.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteOverride(accessToken ?? '', id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['overrides'] });
      void queryClient.invalidateQueries({ queryKey: ['public-slots'] });
      setSavedNotice('Override removed.');
    },
    onError: () => {
      setFormError('Could not remove override. Please try again.');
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
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid override');
      return;
    }

    setFormError(null);
    upsertMutation.mutate(parsed.data);
  };

  if (auth.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading session...</p>;
  }

  if (!auth.isAuthenticated || !accessToken) {
    return (
      <Card className="mx-auto max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Overrides</h1>
        <p className="text-sm text-muted-foreground">Sign in to manage days off and holidays.</p>
        <Button onClick={() => void auth.signinRedirect()}>Sign in</Button>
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
        Could not load overrides. Please try again.
      </Card>
    );
  }

  const { overrides, blockBrazilianHolidays, holidays } = overridesQuery.data;
  const currentYear = holidays[0]?.date.slice(0, 4) ?? '';
  const currentYearHolidays = holidays.filter((h) => h.date.startsWith(currentYear));

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Date overrides</h1>
          <p className="text-sm text-muted-foreground">
            Block days off, toggle national holidays, or set special hours for specific dates.
          </p>
        </div>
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
            <h2 className="text-base font-semibold tracking-tight">Brazilian national holidays</h2>
            <p className="text-sm text-muted-foreground">
              Automatically block fixed and movable national holidays. You can still reopen any date
              with a custom override below.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Switch
              id="block-holidays-switch"
              aria-label="Block Brazilian national holidays"
              checked={blockBrazilianHolidays}
              disabled={holidayMutation.isPending}
              onCheckedChange={(checked) => {
                setSavedNotice(null);
                holidayMutation.mutate(checked);
              }}
            />
            <Label htmlFor="block-holidays-switch" className="text-xs">
              {blockBrazilianHolidays ? 'Blocked' : 'Off'}
            </Label>
          </div>
        </div>

        <Button variant="ghost" size="sm" onClick={() => setShowHolidays((open) => !open)}>
          {showHolidays ? 'Hide' : 'Show'} {currentYear} holidays ({currentYearHolidays.length})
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
        <h2 className="text-base font-semibold tracking-tight">Add date override</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="override-date">Date</Label>
              <Input
                id="override-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="override-label">Label (optional)</Label>
              <Input
                id="override-label"
                placeholder="Vacation, doctor appointment..."
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Switch
              id="override-blocked-switch"
              aria-label="Block entire day"
              checked={isBlocked}
              onCheckedChange={setIsBlocked}
            />
            <Label htmlFor="override-blocked-switch">Block entire day</Label>
          </div>

          {!isBlocked && (
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="override-start">Start time</Label>
                <Input
                  id="override-start"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-32"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="override-end">End time</Label>
                <Input
                  id="override-end"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-32"
                />
              </div>
            </div>
          )}

          <Button type="submit" disabled={upsertMutation.isPending}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {upsertMutation.isPending ? 'Saving...' : 'Add override'}
          </Button>
        </form>
      </Card>

      {/* Existing overrides list */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold tracking-tight">Saved overrides</h2>
        {overrides.length === 0 ? (
          <Card className="py-10 text-center">
            <CalendarOff className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium">No date overrides yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Add a specific date above to block time off or customize your hours.
            </p>
          </Card>
        ) : (
          <Card className="divide-y divide-border p-0">
            {overrides.map((override) => (
              <div
                key={override.id}
                className="flex items-center justify-between gap-4 px-5 py-3.5"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium tabular-nums">{override.date}</span>
                    <span
                      className={
                        override.isBlocked
                          ? 'rounded-full bg-danger-muted px-2 py-0.5 text-[11px] font-medium text-danger'
                          : 'inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground'
                      }
                    >
                      {override.isBlocked ? (
                        'Blocked'
                      ) : (
                        <>
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {override.startTime} – {override.endTime}
                        </>
                      )}
                    </span>
                  </div>
                  {override.label && (
                    <p className="text-xs text-muted-foreground">{override.label}</p>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove override for ${override.date}`}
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
