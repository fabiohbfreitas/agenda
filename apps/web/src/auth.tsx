import * as Sentry from '@sentry/react';
import { useEffect, type ReactNode } from 'react';
import { AuthProvider, useAuth } from 'react-oidc-context';

const oidcConfig = {
  authority: import.meta.env.VITE_OIDC_AUTHORITY ?? 'http://localhost:8080/realms/agenda',
  client_id: import.meta.env.VITE_OIDC_CLIENT_ID ?? 'agenda-web',
  redirect_uri: `${window.location.origin}/app`,
  post_logout_redirect_uri: `${window.location.origin}/`,
  scope: 'openid profile email',
  onSigninCallback: () => {
    window.history.replaceState({}, document.title, window.location.pathname);
  },
};

function SentryAuthSync() {
  const auth = useAuth();

  useEffect(() => {
    if (auth.isAuthenticated && auth.user?.profile.sub) {
      // Attach only the user ID (never email) to Sentry scope.
      Sentry.setUser({ id: auth.user.profile.sub });
    } else {
      Sentry.setUser(null);
    }
  }, [auth.isAuthenticated, auth.user?.profile.sub]);

  return null;
}

export function AgendaAuthProvider({ children }: { children: ReactNode }) {
  return (
    <AuthProvider {...oidcConfig}>
      <SentryAuthSync />
      {children}
    </AuthProvider>
  );
}
