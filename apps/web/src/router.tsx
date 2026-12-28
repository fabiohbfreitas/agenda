import { Button } from '@agenda/ui';
import { useQuery } from '@tanstack/react-query';
import { createRootRoute, createRoute, createRouter, Link, Outlet } from '@tanstack/react-router';
import { useAuth } from 'react-oidc-context';

import { AvailabilityPage } from './availability-page';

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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-lg font-semibold tracking-tight">
            Agenda
          </Link>
          <div className="flex items-center gap-3">
            {auth.isAuthenticated ? (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/app">Dashboard</Link>
                </Button>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/app/availability">Availability</Link>
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void auth.signoutRedirect()}>
                  Sign out
                </Button>
              </>
            ) : (
              <Button size="sm" onClick={() => void auth.signinRedirect()}>
                Sign in
              </Button>
            )}
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-16">
        <Outlet />
      </main>
    </div>
  );
}

export function HomePage() {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    retry: false,
  });

  return (
    <section className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Agenda</h1>
        <p className="text-muted-foreground">
          Simple scheduling for professionals. Share your availability and let guests book a time.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={() => void health.refetch()}>Check API status</Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {health.isPending && 'Checking API status...'}
          {health.isSuccess && `API status: ${health.data.status}`}
          {health.isError && 'API status: unavailable'}
        </p>
      </div>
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
      <section className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">Sign in to manage your scheduling profile.</p>
        <Button onClick={() => void auth.signinRedirect()}>Sign in</Button>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
      {me.isPending && <p className="text-sm text-muted-foreground">Loading profile...</p>}
      {me.isError && (
        <p className="text-sm text-danger">Could not load your profile. Please try again.</p>
      )}
      {me.isSuccess && (
        <dl className="grid gap-3 rounded-base border border-border p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Name</dt>
            <dd className="font-medium">{me.data.name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Username</dt>
            <dd className="font-medium">/{me.data.username}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Timezone</dt>
            <dd className="font-medium">{me.data.timezone}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Slot duration</dt>
            <dd className="font-medium">{me.data.slotDurationMin} min</dd>
          </div>
        </dl>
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

const routeTree = rootRoute.addChildren([indexRoute, dashboardRoute, availabilityRoute]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
