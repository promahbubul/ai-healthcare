import { CssBaseline } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';

import { AuthProvider, RequireAuth } from '@/auth';
import { AppLayout } from '@/layout/AppLayout';
import { LoginPage } from '@/pages/LoginPage';
import { theme } from '@/theme';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
});


const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    // each page loads on first visit, so grid and chart code is not in the first download
    children: [
      { index: true, lazy: () => import('@/pages/OverviewPage').then((m) => ({ Component: m.OverviewPage })) },
      { path: 'users', lazy: () => import('@/pages/UsersPage').then((m) => ({ Component: m.UsersPage })) },
      { path: 'doctors', lazy: () => import('@/pages/DoctorsPage').then((m) => ({ Component: m.DoctorsPage })) },
      { path: 'reviews', lazy: () => import('@/pages/ReviewsPage').then((m) => ({ Component: m.ReviewsPage })) },
      { path: 'appointments', lazy: () => import('@/pages/AppointmentsPage').then((m) => ({ Component: m.AppointmentsPage })) },
      { path: 'audit', lazy: () => import('@/pages/AuditLogPage').then((m) => ({ Component: m.AuditLogPage })) },
      { path: '*', lazy: () => import('@/pages/NotFoundPage').then((m) => ({ Component: m.NotFoundPage })) },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={theme} defaultMode="system">
      <CssBaseline enableColorScheme />
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
