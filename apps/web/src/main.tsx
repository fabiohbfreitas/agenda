import * as Sentry from '@sentry/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './index.css';
import './i18n';
import { AgendaAuthProvider } from './auth';
import { router } from './router';
import { initWebSentry } from './sentry';

initWebSentry();

const queryClient = new QueryClient();
const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element #root not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <Sentry.ErrorBoundary
      fallback={<p className="p-8 text-sm">Something went wrong. Please reload the page.</p>}
    >
      <AgendaAuthProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AgendaAuthProvider>
    </Sentry.ErrorBoundary>
  </StrictMode>,
);
