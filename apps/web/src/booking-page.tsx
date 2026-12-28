import { groupSlotsByDate, type TimeSlot } from '@agenda/contracts';
import { Button, Calendar, Card, Label } from '@agenda/ui';
import { useQuery } from '@tanstack/react-query';
import { addDays, endOfMonth, format, startOfDay, startOfMonth } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { AlertCircle, Clock, Globe } from 'lucide-react';
import { useMemo, useState } from 'react';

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
    throw new Error(`Failed to load profile (${response.status})`);
  }
  return (await response.json()) as PublicProfile;
}

async function fetchSlots(username: string, from: string, to: string): Promise<SlotsResponse> {
  const params = new URLSearchParams({ from, to });
  const response = await fetch(
    `${apiBaseUrl}/public/${encodeURIComponent(username)}/slots?${params.toString()}`,
  );
  if (!response.ok) {
    throw new Error(`Failed to load slots (${response.status})`);
  }
  return (await response.json()) as SlotsResponse;
}

export function BookingPage({ username }: { username: string }) {
  const timezones = useMemo(() => getSupportedTimezones(), []);
  const [visitorTimezone, setVisitorTimezone] = useState(
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(() => startOfDay(new Date()));

  // Pad range by 1 day on each side so visitor timezones crossing midnight never miss slots.
  const rangeFrom = format(addDays(startOfMonth(month), -1), 'yyyy-MM-dd');
  const rangeTo = format(addDays(endOfMonth(month), 1), 'yyyy-MM-dd');

  const profileQuery = useQuery({
    queryKey: ['public-profile', username],
    queryFn: () => fetchPublicProfile(username),
    retry: false,
  });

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

  if (profileQuery.isPending) {
    return <Card className="h-[26rem] animate-pulse bg-muted/40" />;
  }

  if (profileQuery.isError) {
    const isNotFound = profileQuery.error.message === 'NOT_FOUND';
    return (
      <Card className="mx-auto max-w-md space-y-3 text-center">
        <AlertCircle className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
        <h1 className="text-xl font-semibold tracking-tight">
          {isNotFound ? 'User not found' : 'Could not load booking page'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isNotFound
            ? `No scheduling page exists for /${username}.`
            : 'Please try again in a moment.'}
        </p>
      </Card>
    );
  }

  const profile = profileQuery.data;
  const initial = (profile.name[0] ?? profile.username[0] ?? '?').toUpperCase();

  return (
    <Card className="overflow-hidden p-0">
      <div className="grid divide-y divide-border lg:grid-cols-[260px_1fr_240px] lg:divide-x lg:divide-y-0">
        {/* Host info */}
        <aside className="flex flex-col gap-5 p-6">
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
              <span className="tabular-nums">{profile.slotDurationMin} min meeting</span>
            </p>
          </div>

          <div className="mt-auto space-y-1.5 pt-4">
            <Label htmlFor="visitor-timezone" className="flex items-center gap-1.5 text-xs">
              <Globe className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              Timezone
            </Label>
            <select
              id="visitor-timezone"
              value={visitorTimezone}
              onChange={(event) => setVisitorTimezone(event.target.value)}
              className="h-9 w-full rounded-base border border-border bg-surface px-2.5 text-xs text-foreground shadow-2xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {timezones.map((tz) => (
                <option key={tz} value={tz}>
                  {tz.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </div>
        </aside>

        {/* Calendar */}
        <div className="flex items-center justify-center p-6">
          <Calendar
            mode="single"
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
        <div className="flex flex-col gap-3 p-6">
          <h2 className="text-sm font-semibold">
            {selectedDate ? format(selectedDate, 'EEE, MMM d') : 'Select a date'}
          </h2>

          {slotsQuery.isPending && (
            <div className="space-y-2">
              <div className="h-9 animate-pulse rounded-base bg-muted" />
              <div className="h-9 animate-pulse rounded-base bg-muted" />
              <div className="h-9 animate-pulse rounded-base bg-muted" />
            </div>
          )}

          {slotsQuery.isError && (
            <p className="text-sm text-danger">Could not load available times.</p>
          )}

          {slotsQuery.isSuccess && daySlots.length === 0 && (
            <p className="text-sm text-muted-foreground">No available times for this day.</p>
          )}

          {slotsQuery.isSuccess && daySlots.length > 0 && (
            <div className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
              {daySlots.map((slot) => (
                <Button key={slot.startUtc} variant="secondary" className="w-full tabular-nums">
                  {formatInTimeZone(new Date(slot.startUtc), visitorTimezone, 'HH:mm')}
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
