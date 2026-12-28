import { Button } from '@agenda/ui';
import { useQuery } from '@tanstack/react-query';
import { createRootRoute, createRoute, createRouter, Outlet } from '@tanstack/react-router';

interface HealthResponse {
  status: string;
}

const apiBaseUrl = import.meta.env.VITE_API_URL ?? '/api';

async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${apiBaseUrl}/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return (await response.json()) as HealthResponse;
}

function RootLayout() {
  return (
    <div className="min-h-screen bg-background text-foreground">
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

const rootRoute = createRootRoute({ component: RootLayout });
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage,
});

const routeTree = rootRoute.addChildren([indexRoute]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
