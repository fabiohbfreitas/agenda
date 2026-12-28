import { updateProfileSchema, type UpdateProfileInput } from '@agenda/contracts';
import {
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
} from '@agenda/ui';
import { useForm } from '@tanstack/react-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from 'react-oidc-context';

import { toApiError } from './lib/api-error';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api';

interface MeResponse {
  id: string;
  username: string;
  name: string;
  email: string;
  timezone: string;
  slotDurationMin: number;
  bufferMin: number;
  minNoticeHours: number;
  maxDaysAhead: number;
  blockBrazilianHolidays: boolean;
}

class UsernameConflictError extends Error {
  constructor() {
    super('USERNAME_TAKEN');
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

async function fetchMe(accessToken: string): Promise<MeResponse> {
  const response = await fetch(`${apiBaseUrl}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw await toApiError(response, `Failed to load profile (${response.status})`);
  }
  return (await response.json()) as MeResponse;
}

async function patchMe(accessToken: string, input: UpdateProfileInput): Promise<MeResponse> {
  const response = await fetch(`${apiBaseUrl}/me`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  if (response.status === 409) {
    throw new UsernameConflictError();
  }
  if (!response.ok) {
    throw await toApiError(response, `Failed to update profile (${response.status})`);
  }
  return (await response.json()) as MeResponse;
}

async function resetMeSettings(accessToken: string): Promise<MeResponse> {
  const response = await fetch(`${apiBaseUrl}/me/settings/reset`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw await toApiError(response, `Failed to reset settings (${response.status})`);
  }
  return (await response.json()) as MeResponse;
}

async function deleteAccount(accessToken: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/me`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw await toApiError(response, `Failed to delete account (${response.status})`);
  }
}

function SettingsForm({
  profile,
  accessToken,
  onReset,
  onDelete,
}: {
  profile: MeResponse;
  accessToken: string;
  onReset: () => void;
  onDelete: () => void;
}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const timezones = useMemo(() => getSupportedTimezones(), []);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const mutation = useMutation({
    mutationFn: (input: UpdateProfileInput) => patchMe(accessToken, input),
    onSuccess: (updated) => {
      queryClient.setQueryData(['me'], updated);
      void queryClient.invalidateQueries({ queryKey: ['public-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['public-slots'] });
      setFormError(null);
      setSavedNotice(true);
    },
    onError: (error) => {
      if (error instanceof UsernameConflictError) {
        setFormError(t('settings.usernameTaken'));
      } else {
        setFormError(t('settings.saveError'));
      }
    },
  });

  const form = useForm({
    defaultValues: {
      name: profile.name,
      username: profile.username,
      timezone: profile.timezone,
      slotDurationMin: profile.slotDurationMin,
      bufferMin: profile.bufferMin,
      minNoticeHours: profile.minNoticeHours,
      maxDaysAhead: profile.maxDaysAhead,
    },
    onSubmit: async ({ value }) => {
      setSavedNotice(false);
      const parsed = updateProfileSchema.safeParse({
        name: value.name,
        username: value.username,
        timezone: value.timezone,
        slotDurationMin: Number(value.slotDurationMin),
        bufferMin: Number(value.bufferMin),
        minNoticeHours: Number(value.minNoticeHours),
        maxDaysAhead: Number(value.maxDaysAhead),
      });
      if (!parsed.success) {
        setFormError(parsed.error.issues[0]?.message ?? t('settings.invalidSettings'));
        return;
      }
      setFormError(null);
      await mutation.mutateAsync(parsed.data);
    },
  });

  return (
    <div className="space-y-6">
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit();
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">{t('settings.title')}</h1>
          <div className="flex items-center gap-3">
            <div className="flex min-w-[4.5rem] justify-end">
              {savedNotice && (
                <span
                  aria-live="polite"
                  className="inline-flex items-center gap-1.5 rounded-full bg-success-muted px-3 py-1 text-xs font-medium text-success"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {t('common.saved')}
                </span>
              )}
            </div>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? t('common.saving') : t('common.saveChanges')}
            </Button>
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

        <Card className="space-y-5">
          <h2 className="text-base font-semibold tracking-tight">{t('settings.profileTitle')}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <form.Field name="name">
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor="settings-name">{t('settings.displayName')}</Label>
                  <Input
                    id="settings-name"
                    value={field.state.value}
                    onChange={(e) => {
                      setSavedNotice(false);
                      field.handleChange(e.target.value);
                    }}
                    required
                  />
                </div>
              )}
            </form.Field>

            <form.Field name="username">
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor="settings-username">{t('settings.username')}</Label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm text-muted-foreground">/</span>
                    <Input
                      id="settings-username"
                      value={field.state.value}
                      onChange={(e) => {
                        setSavedNotice(false);
                        field.handleChange(e.target.value);
                      }}
                      required
                    />
                  </div>
                </div>
              )}
            </form.Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <form.Field name="timezone">
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor="settings-timezone">{t('common.timezone')}</Label>
                  <Select
                    id="settings-timezone"
                    value={field.state.value}
                    onChange={(e) => {
                      setSavedNotice(false);
                      field.handleChange(e.target.value);
                    }}
                  >
                    {timezones.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz.replaceAll('_', ' ')}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </form.Field>
          </div>
        </Card>

        <Card className="space-y-5">
          <h2 className="text-base font-semibold tracking-tight">{t('settings.rulesTitle')}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <form.Field name="slotDurationMin">
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor="settings-duration">{t('settings.slotDuration')}</Label>
                  <Input
                    id="settings-duration"
                    type="number"
                    min={10}
                    max={240}
                    value={field.state.value}
                    onChange={(e) => {
                      setSavedNotice(false);
                      field.handleChange(Number(e.target.value));
                    }}
                  />
                </div>
              )}
            </form.Field>

            <form.Field name="bufferMin">
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor="settings-buffer">{t('settings.bufferMin')}</Label>
                  <Input
                    id="settings-buffer"
                    type="number"
                    min={0}
                    max={120}
                    value={field.state.value}
                    onChange={(e) => {
                      setSavedNotice(false);
                      field.handleChange(Number(e.target.value));
                    }}
                  />
                </div>
              )}
            </form.Field>

            <form.Field name="minNoticeHours">
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor="settings-notice">{t('settings.minNoticeHours')}</Label>
                  <Input
                    id="settings-notice"
                    type="number"
                    min={0}
                    max={168}
                    value={field.state.value}
                    onChange={(e) => {
                      setSavedNotice(false);
                      field.handleChange(Number(e.target.value));
                    }}
                  />
                </div>
              )}
            </form.Field>

            <form.Field name="maxDaysAhead">
              {(field) => (
                <div className="space-y-1.5">
                  <Label htmlFor="settings-ahead">{t('settings.maxDaysAhead')}</Label>
                  <Input
                    id="settings-ahead"
                    type="number"
                    min={1}
                    max={365}
                    value={field.state.value}
                    onChange={(e) => {
                      setSavedNotice(false);
                      field.handleChange(Number(e.target.value));
                    }}
                  />
                </div>
              )}
            </form.Field>
          </div>
        </Card>
      </form>

      <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-tight">{t('settings.resetTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('settings.resetDescription')}</p>
        </div>
        <Button variant="secondary" className="shrink-0" onClick={onReset}>
          {t('settings.resetButton')}
        </Button>
      </Card>

      <Card className="flex flex-col items-start justify-between gap-4 border-danger/30 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h2 className="text-base font-semibold tracking-tight text-danger">
            {t('settings.deleteTitle')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('settings.deleteDescription')}</p>
        </div>
        <Button variant="danger" className="shrink-0" onClick={onDelete}>
          {t('settings.deleteButton')}
        </Button>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const auth = useAuth();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const accessToken = auth.user?.access_token;
  const [resetOpen, setResetOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => fetchMe(accessToken ?? ''),
    enabled: auth.isAuthenticated && Boolean(accessToken),
    retry: false,
  });

  const resetMutation = useMutation({
    mutationFn: () => resetMeSettings(accessToken ?? ''),
    onSuccess: (updated) => {
      queryClient.setQueryData(['me'], updated);
      void queryClient.invalidateQueries({ queryKey: ['overrides'] });
      void queryClient.invalidateQueries({ queryKey: ['public-slots'] });
      setResetOpen(false);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteAccount(accessToken ?? ''),
    onSuccess: () => {
      setDeleteOpen(false);
      void auth.signoutRedirect();
    },
  });

  if (auth.isLoading) {
    return <p className="text-sm text-muted-foreground">{t('common.loadingSession')}</p>;
  }

  if (!auth.isAuthenticated || !accessToken) {
    return (
      <Card className="mx-auto max-w-md space-y-4 text-center">
        <h1 className="text-xl font-semibold tracking-tight">{t('settings.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('settings.signInPrompt')}</p>
        <Button onClick={() => void auth.signinRedirect()}>{t('common.signIn')}</Button>
      </Card>
    );
  }

  if (me.isPending) {
    return <Card className="h-80 animate-pulse bg-muted/40" />;
  }

  if (me.isError) {
    return (
      <Card className="flex items-center gap-2 border-danger/30 bg-danger-muted/50 text-sm text-danger">
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        {t('settings.loadError')}
      </Card>
    );
  }

  return (
    <>
      <SettingsForm
        key={me.data.id}
        profile={me.data}
        accessToken={accessToken}
        onReset={() => setResetOpen(true)}
        onDelete={() => setDeleteOpen(true)}
      />

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('settings.resetDialogTitle')}</DialogTitle>
            <DialogDescription>{t('settings.resetDialogDescription')}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setResetOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button disabled={resetMutation.isPending} onClick={() => resetMutation.mutate()}>
              {resetMutation.isPending ? t('settings.resetting') : t('settings.confirmReset')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('settings.deleteDialogTitle')}</DialogTitle>
            <DialogDescription>{t('settings.deleteDialogDescription')}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              {t('settings.keepAccount')}
            </Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              {deleteMutation.isPending ? t('settings.deleting') : t('settings.confirmDelete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
