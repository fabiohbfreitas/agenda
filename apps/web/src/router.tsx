import { Button } from '@agenda/ui';
import { useQuery } from '@tanstack/react-query';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  useRouterState,
} from '@tanstack/react-router';
import { CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from 'react-oidc-context';

import { AvailabilityPage } from './availability-page';
import { BookingPage } from './booking-page';
import { DashboardPage } from './dashboard-page';
import { LanguageSwitcher } from './language-switcher';
import { ManageBookingPage } from './manage-booking-page';
import { OverridesPage } from './overrides-page';
import { SettingsPage } from './settings-page';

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
  const auth = useAuth();
  const { t } = useTranslation();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/85 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl flex-col px-4 sm:px-6 md:h-14 md:flex-row md:items-center md:justify-between md:gap-6">
          <div className="flex h-14 items-center justify-between md:h-auto md:justify-start md:gap-6">
            <Link to="/" className="flex items-center gap-2 text-base font-semibold tracking-tight">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
              </span>
              {t('common.brand')}
            </Link>

            <div className="flex items-center gap-2 md:hidden">
              <LanguageSwitcher />
              {auth.isAuthenticated ? (
                <Button variant="secondary" size="sm" onClick={() => void auth.signoutRedirect()}>
                  {t('common.signOut')}
                </Button>
              ) : (
                <Button size="sm" onClick={() => void auth.signinRedirect()}>
                  {t('common.signIn')}
                </Button>
              )}
            </div>
          </div>

          {auth.isAuthenticated && (
            <nav
              className="-mx-4 flex items-center gap-1 overflow-x-auto border-t border-border px-4 py-2 sm:-mx-6 sm:px-6 md:mx-0 md:flex-1 md:border-t-0 md:px-0 md:py-0"
              aria-label={t('nav.mainLabel')}
            >
              <Button
                asChild
                variant="ghost"
                size="sm"
                className={pathname === '/app' ? 'shrink-0 bg-muted text-foreground' : 'shrink-0'}
              >
                <Link to="/app">{t('nav.dashboard')}</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className={
                  pathname === '/app/availability'
                    ? 'shrink-0 bg-muted text-foreground'
                    : 'shrink-0'
                }
              >
                <Link to="/app/availability">{t('nav.availability')}</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className={
                  pathname === '/app/overrides' ? 'shrink-0 bg-muted text-foreground' : 'shrink-0'
                }
              >
                <Link to="/app/overrides">{t('nav.overrides')}</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className={
                  pathname === '/app/settings' ? 'shrink-0 bg-muted text-foreground' : 'shrink-0'
                }
              >
                <Link to="/app/settings">{t('nav.settings')}</Link>
              </Button>
            </nav>
          )}

          <div className="hidden items-center gap-2 md:flex">
            <LanguageSwitcher />
            {auth.isAuthenticated ? (
              <Button variant="secondary" size="sm" onClick={() => void auth.signoutRedirect()}>
                {t('common.signOut')}
              </Button>
            ) : (
              <Button size="sm" onClick={() => void auth.signinRedirect()}>
                {t('common.signIn')}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}

export function HomePage() {
  const auth = useAuth();
  const { t } = useTranslation();
  const health = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    retry: false,
  });

  return (
    <section className="mx-auto max-w-2xl space-y-8 py-8 text-center sm:py-12">
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t('home.title')}</h1>
        <p className="text-base text-muted-foreground">{t('home.subtitle')}</p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {auth.isAuthenticated ? (
          <Button asChild size="lg">
            <Link to="/app/availability">{t('home.manageAvailability')}</Link>
          </Button>
        ) : (
          <Button size="lg" onClick={() => void auth.signinRedirect()}>
            {t('home.getStarted')}
          </Button>
        )}
        <Button variant="secondary" size="lg" onClick={() => void health.refetch()}>
          {t('home.checkApiStatus')}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {health.isPending && t('home.apiChecking')}
        {health.isSuccess && t('home.apiStatus', { status: health.data.status })}
        {health.isError && t('home.apiUnavailable')}
      </p>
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
const overridesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/app/overrides',
  component: OverridesPage,
});
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/app/settings',
  component: SettingsPage,
});
const manageBookingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/booking/$token',
  component: function ManageBookingRoute() {
    const { token } = manageBookingRoute.useParams();
    return <ManageBookingPage token={token} />;
  },
});
const publicBookingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/$username',
  component: function PublicBookingRoute() {
    const { username } = publicBookingRoute.useParams();
    return <BookingPage username={username} />;
  },
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  dashboardRoute,
  availabilityRoute,
  overridesRoute,
  settingsRoute,
  manageBookingRoute,
  publicBookingRoute,
]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
