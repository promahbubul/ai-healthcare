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
      { path: 'payments', lazy: () => import('@/pages/PaymentsPage').then((m) => ({ Component: m.PaymentsPage })) },
      { path: 'appointments', lazy: () => import('@/pages/AppointmentsPage').then((m) => ({ Component: m.AppointmentsPage })) },
      { path: 'clinics', lazy: () => import('@/pages/ClinicsPage').then((m) => ({ Component: m.ClinicsPage })) },
      { path: 'support', lazy: () => import('@/pages/SupportPage').then((m) => ({ Component: m.SupportPage })) },
      { path: 'ai/sources', lazy: () => import('@/pages/AiSourcesPage').then((m) => ({ Component: m.AiSourcesPage })) },
      { path: 'ai/incidents', lazy: () => import('@/pages/AiIncidentsPage').then((m) => ({ Component: m.AiIncidentsPage })) },
      { path: 'notifications', lazy: () => import('@/pages/TemplatesPage').then((m) => ({ Component: m.TemplatesPage })) },
      { path: 'roles', lazy: () => import('@/pages/RolesPage').then((m) => ({ Component: m.RolesPage })) },
      { path: 'settings', lazy: () => import('@/pages/SettingsPage').then((m) => ({ Component: m.SettingsPage })) },
      { path: 'sms', lazy: () => import('@/pages/SmsPage').then((m) => ({ Component: m.SmsPage })) },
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
