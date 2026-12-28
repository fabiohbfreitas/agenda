import { Button, Card } from '@agenda/ui';
import { useQuery } from '@tanstack/react-query';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  useRouterState,
} from '@tanstack/react-router';
import { CalendarDays, Clock, Globe, LogOut, User } from 'lucide-react';
import { useAuth } from 'react-oidc-context';

import { AvailabilityPage } from './availability-page';
import { BookingPage } from './booking-page';
import { ManageBookingPage } from './manage-booking-page';

interface HealthResponse {
  status: string;
}

interface MeResponse {
  id: string;
  username: string;
  name: string;
  email: string;
  timezone: string;
  slotDurationMin: number;
}

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api';

async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${apiBaseUrl}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return (await response.json()) as HealthResponse;
}

async function fetchMe(accessToken: string): Promise<MeResponse> {
  const response = await fetch(`${apiBaseUrl}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Failed to load profile (${response.status})`);
  }
  return (await response.json()) as MeResponse;
}

function RootLayout() {
  const auth = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/85 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-6">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2 text-base font-semibold tracking-tight">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
              </span>
              Agenda
            </Link>

            {auth.isAuthenticated && (
              <nav className="flex items-center gap-1" aria-label="Main navigation">
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className={pathname === '/app' ? 'bg-muted text-foreground' : ''}
                >
                  <Link to="/app">Dashboard</Link>
                </Button>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className={pathname === '/app/availability' ? 'bg-muted text-foreground' : ''}
                >
                  <Link to="/app/availability">Availability</Link>
                </Button>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2">
            {auth.isAuthenticated ? (
              <Button variant="secondary" size="sm" onClick={() => void auth.signoutRedirect()}>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </Button>
            ) : (
              <Button size="sm" onClick={() => void auth.signinRedirect()}>
                Sign in
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10">
        <Outlet />
      </main>
    </div>
  );
}

export function HomePage() {
  const auth = useAuth();
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    retry: false,
  });

  return (
    <section className="mx-auto max-w-2xl space-y-8 py-12 text-center">
      <div className="space-y-3">
        <h1 className="text-4xl font-semibold tracking-tight">Scheduling, made simple.</h1>
        <p className="text-base text-muted-foreground">
          Define your weekly availability, share your booking link, and let guests pick a time in
          their own timezone.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {auth.isAuthenticated ? (
          <Button asChild size="lg">
            <Link to="/app/availability">Manage availability</Link>
          </Button>
        ) : (
          <Button size="lg" onClick={() => void auth.signinRedirect()}>
            Get started
          </Button>
        )}
        <Button variant="secondary" size="lg" onClick={() => void health.refetch()}>
          Check API status
        </Button>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {health.isPending && 'Checking API status...'}
        {health.isSuccess && `API status: ${health.data.status}`}
        {health.isError && 'API status: unavailable'}
      </p>
    </section>
  );
}

function DashboardPage() {
  const auth = useAuth();
  const accessToken = auth.user?.access_token;

  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => fetchMe(accessToken ?? ''),
    enabled: auth.isAuthenticated && Boolean(accessToken),
    retry: false,
  });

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

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Your scheduling profile and booking settings.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {me.isSuccess && (
            <Button asChild variant="secondary">
              <Link to="/$username" params={{ username: me.data.username }}>
                View booking page
              </Link>
            </Button>
          )}
          <Button asChild variant="primary">
            <Link to="/app/availability">Edit availability</Link>
          </Button>
        </div>
      </div>

      {me.isPending && <Card className="h-32 animate-pulse bg-muted/40" />}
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
    </section>
  );
}

const rootRoute = createRootRoute({ component: RootLayout });
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
});
const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/app',
  component: DashboardPage,
});
const availabilityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/app/availability',
  component: AvailabilityPage,
});
const publicBookingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$username',
  component: function PublicBookingRoute() {
    const { username } = publicBookingRoute.useParams();
    return <BookingPage username={username} />;
  },
});

const manageBookingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/booking/$token',
  component: function ManageBookingRoute() {
    const { token } = manageBookingRoute.useParams();
    return <ManageBookingPage token={token} />;
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  dashboardRoute,
  availabilityRoute,
  manageBookingRoute,
  publicBookingRoute,
]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
