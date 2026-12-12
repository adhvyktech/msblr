import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './theme.css';
import './theme-d.css';
import './i18n';
import { router } from './router';
import { ThemeProvider } from './theme';
import { AuthProvider } from '@/lib/auth';
import { ToastProvider } from '@/components/ui/Toast';
import { ApiError } from '@/lib/api';
import { APP_MODE } from '@/lib/appMode';
import { initNative, isNative } from '@/lib/native';

initNative();
if (APP_MODE) document.querySelector('meta[name=viewport]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
if (APP_MODE && 'serviceWorker' in navigator) void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
const NativeShell = isNative ? lazy(() => import('@/components/native/NativeShell')) : null;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <RouterProvider router={router} />
            {NativeShell ? <Suspense fallback={null}><NativeShell /></Suspense> : null}
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
);
