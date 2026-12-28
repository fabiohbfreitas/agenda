import {
  setAvailabilitySchema,
  WEEKDAY_LABELS,
  type AvailabilityRuleInput,
} from '@agenda/contracts';
import { Button, Card, CardDescription, CardHeader, CardTitle, Input, Label } from '@agenda/ui';
import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <form.Field name="rules">
        {(field) => {
          const rules = field.state.value;

          const updateRule = (index: number, patch: Partial<AvailabilityRuleInput>) => {
            setSavedNotice(false);
            field.handleChange(
              rules.map((rule, idx) => (idx === index ? { ...rule, ...patch } : rule)),
            );
          };

          const removeRule = (index: number) => {
            setSavedNotice(false);
            field.handleChange(rules.filter((_, idx) => idx !== index));
          };

          const addRule = (weekday: number) => {
            setSavedNotice(false);
            const dayRules = rules.filter((r) => r.weekday === weekday);
            const defaultStart = dayRules.length > 0 ? '13:00' : '09:00';
            const defaultEnd = dayRules.length > 0 ? '17:00' : '12:00';
            field.handleChange([
              ...rules,
              { weekday, startTime: defaultStart, endTime: defaultEnd },
            ]);
          };

          return (
            <div className="space-y-3">
              {WEEKDAY_LABELS.map((label, weekday) => {
                const dayEntries = rules
                  .map((rule, index) => ({ rule, index }))
                  .filter((entry) => entry.rule.weekday === weekday);

                return (
                  <Card key={label} className="space-y-3 p-4">
                    <div className="flex items-center justify-between gap-4">
                      <h2 className="text-sm font-semibold">{label}</h2>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => addRule(weekday)}
                        aria-label={`Add interval for ${label}`}
                      >
                        Add interval
                      </Button>
                    </div>

                    {dayEntries.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Unavailable</p>
                    ) : (
                      <div className="space-y-2">
                        {dayEntries.map(({ rule, index }) => (
                          <div key={index} className="flex flex-wrap items-end gap-3">
                            <div className="space-y-1">
                              <Label htmlFor={`start-${index}`}>Start</Label>
                              <Input
                                id={`start-${index}`}
                                type="time"
                                value={rule.startTime}
                                onChange={(e) => updateRule(index, { startTime: e.target.value })}
                                className="w-32"
                              />
                            </div>
                            <div className="space-y-1">
                              <Label htmlFor={`end-${index}`}>End</Label>
                              <Input
                                id={`end-${index}`}
                                type="time"
                                value={rule.endTime}
                                onChange={(e) => updateRule(index, { endTime: e.target.value })}
                                className="w-32"
                              />
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => removeRule(index)}
                              aria-label={`Remove interval ${index + 1} for ${label}`}
                            >
                              Remove
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          );
        }}
      </form.Field>

      {validationError && (
        <p className="text-sm text-danger" role="alert">
          {validationError}
        </p>
      )}
      {mutation.isError && (
        <p className="text-sm text-danger" role="alert">
          Could not save availability. Please try again.
        </p>
      )}

      <div className="flex items-center gap-4">
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving...' : 'Save availability'}
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {savedNotice && 'Availability saved.'}
        </p>
      </div>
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
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Availability</h1>
        <p className="text-muted-foreground">Sign in to configure your weekly hours.</p>
        <Button onClick={() => void auth.signinRedirect()}>Sign in</Button>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <CardHeader>
        <CardTitle className="text-2xl">Weekly availability</CardTitle>
        <CardDescription>
          Define the hours guests can book with you each week. Overlapping intervals are not
          allowed.
        </CardDescription>
      </CardHeader>

      {availability.isPending && (
        <p className="text-sm text-muted-foreground">Loading availability...</p>
      )}
      {availability.isError && (
        <p className="text-sm text-danger">Could not load your availability. Please try again.</p>
      )}
      {availability.isSuccess && (
        <AvailabilityForm initialRules={availability.data.rules} accessToken={accessToken} />
      )}
    </section>
  );
}
