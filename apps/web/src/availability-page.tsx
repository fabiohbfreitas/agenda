import {
  setAvailabilitySchema,
  WEEKDAY_LABELS,
  type AvailabilityRuleInput,
} from '@agenda/contracts';
import { Button, Card, Input, Label, Switch } from '@agenda/ui';
import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from 'react-oidc-context';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api';

interface AvailabilityResponse {
  rules: AvailabilityRuleInput[];
}

async function fetchAvailability(accessToken: string): Promise<AvailabilityResponse> {
  const response = await fetch(`${apiBaseUrl}/me/availability`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Failed to load availability (${response.status})`);
  }
  return (await response.json()) as AvailabilityResponse;
}

async function saveAvailability(
  accessToken: string,
  rules: AvailabilityRuleInput[],
): Promise<AvailabilityResponse> {
  const response = await fetch(`${apiBaseUrl}/me/availability`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ rules }),
  });
  if (!response.ok) {
    throw new Error(`Failed to save availability (${response.status})`);
  }
  return (await response.json()) as AvailabilityResponse;
}

function AvailabilityForm({
  initialRules,
  accessToken,
}: {
  initialRules: AvailabilityRuleInput[];
  accessToken: string;
}) {
  const queryClient = useQueryClient();
  const [validationError, setValidationError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const mutation = useMutation({
    mutationFn: (rules: AvailabilityRuleInput[]) => saveAvailability(accessToken, rules),
    onSuccess: (data) => {
      queryClient.setQueryData(['availability'], data);
      setValidationError(null);
      setSavedNotice(true);
    },
  });

  const form = useForm({
    defaultValues: { rules: initialRules },
    onSubmit: async ({ value }) => {
      setSavedNotice(false);
      const parsed = setAvailabilitySchema.safeParse(value);
      if (!parsed.success) {
        setValidationError(parsed.error.issues[0]?.message ?? 'Invalid availability rules');
        return;
      }
      setValidationError(null);
      await mutation.mutateAsync(parsed.data.rules);
    },
  });

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Availability</h1>
          <p className="text-sm text-muted-foreground">
            Configure when people can book time with you each week.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex min-w-[4.5rem] justify-end">
            {savedNotice && (
              <span
                className="inline-flex items-center gap-1.5 rounded-full bg-success-muted px-3 py-1 text-xs font-medium text-success"
                aria-live="polite"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Saved
              </span>
            )}
          </div>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save changes'}
          </Button>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-base border border-danger/30 bg-danger-muted px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validationError}</span>
        </div>
      )}

      {mutation.isError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-base border border-danger/30 bg-danger-muted px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Could not save availability. Please try again.</span>
        </div>
      )}

      <Card className="divide-y divide-border p-0">
        <form.Field name="rules">
          {(field) => {
            const rules = field.state.value;

            const updateRule = (index: number, patch: Partial<AvailabilityRuleInput>) => {
              setSavedNotice(false);
              setValidationError(null);
              field.handleChange(
                rules.map((rule, idx) => (idx === index ? { ...rule, ...patch } : rule)),
              );
            };

            const removeRule = (index: number) => {
              setSavedNotice(false);
              setValidationError(null);
              field.handleChange(rules.filter((_, idx) => idx !== index));
            };

            const addRule = (weekday: number) => {
              setSavedNotice(false);
              setValidationError(null);
              const dayRules = rules.filter((r) => r.weekday === weekday);
              const defaultStart = dayRules.length > 0 ? '13:00' : '09:00';
              const defaultEnd = dayRules.length > 0 ? '17:00' : '12:00';
              field.handleChange([
                ...rules,
                { weekday, startTime: defaultStart, endTime: defaultEnd },
              ]);
            };

            const toggleDay = (weekday: number, enabled: boolean) => {
              setSavedNotice(false);
              setValidationError(null);
              if (enabled) {
                field.handleChange([...rules, { weekday, startTime: '09:00', endTime: '17:00' }]);
              } else {
                field.handleChange(rules.filter((rule) => rule.weekday !== weekday));
              }
            };

            return WEEKDAY_LABELS.map((label, weekday) => {
              const dayEntries = rules
                .map((rule, index) => ({ rule, index }))
                .filter((entry) => entry.rule.weekday === weekday);
              const isEnabled = dayEntries.length > 0;
              const switchId = `day-switch-${weekday}`;

              return (
                <div
                  key={label}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="flex h-9 w-40 shrink-0 items-center gap-3">
                    <Switch
                      id={switchId}
                      checked={isEnabled}
                      onCheckedChange={(checked) => toggleDay(weekday, checked)}
                      aria-label={`Toggle ${label}`}
                    />
                    <Label
                      htmlFor={switchId}
                      className={isEnabled ? 'text-foreground' : 'text-muted-foreground'}
                    >
                      {label}
                    </Label>
                  </div>

                  {!isEnabled ? (
                    <div className="flex h-9 flex-1 items-center text-sm text-muted-foreground">
                      Unavailable
                    </div>
                  ) : (
                    <div className="flex flex-1 flex-col gap-2">
                      {dayEntries.map(({ rule, index }, entryPos) => (
                        <div key={index} className="flex flex-wrap items-center gap-2">
                          <Input
                            id={`start-${index}`}
                            type="time"
                            aria-label={`${label} start time ${entryPos + 1}`}
                            value={rule.startTime}
                            onChange={(e) => updateRule(index, { startTime: e.target.value })}
                            className="w-[7.25rem]"
                          />
                          <span className="text-muted-foreground" aria-hidden="true">
                            –
                          </span>
                          <Input
                            id={`end-${index}`}
                            type="time"
                            aria-label={`${label} end time ${entryPos + 1}`}
                            value={rule.endTime}
                            onChange={(e) => updateRule(index, { endTime: e.target.value })}
                            className="w-[7.25rem]"
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeRule(index)}
                            aria-label={`Remove interval ${entryPos + 1} for ${label}`}
                            title="Remove interval"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                          {entryPos === dayEntries.length - 1 && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => addRule(weekday)}
                              aria-label={`Add interval for ${label}`}
                              title="Add interval"
                            >
                              <Plus className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            });
          }}
        </form.Field>
      </Card>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        Times are saved in your profile timezone. Adjacent intervals like 09:00–12:00 and
        12:00–17:00 are allowed.
      </p>
    </form>
  );
}

export function AvailabilityPage() {
  const auth = useAuth();
  const accessToken = auth.user?.access_token;

  const availability = useQuery({
    queryKey: ['availability'],
    queryFn: () => fetchAvailability(accessToken ?? ''),
    enabled: auth.isAuthenticated && Boolean(accessToken),
    retry: false,
  });

  if (auth.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading session...</p>;
  }

  if (!auth.isAuthenticated || !accessToken) {
    return (
      <Card className="mx-auto max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Availability</h1>
        <p className="text-sm text-muted-foreground">Sign in to configure your weekly hours.</p>
        <Button onClick={() => void auth.signinRedirect()}>Sign in</Button>
      </Card>
    );
  }

  if (availability.isPending) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-44 animate-pulse rounded-base bg-muted" />
        <Card className="h-96 animate-pulse bg-muted/40" />
      </div>
    );
  }

  if (availability.isError) {
    return (
      <Card className="space-y-3 border-danger/30 bg-danger-muted/50">
        <div className="flex items-center gap-2 text-sm font-medium text-danger">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          Could not load your availability.
        </div>
        <Button variant="secondary" size="sm" onClick={() => void availability.refetch()}>
          Try again
        </Button>
      </Card>
    );
  }

  return <AvailabilityForm initialRules={availability.data.rules} accessToken={accessToken} />;
}
