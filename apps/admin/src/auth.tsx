import { Box, CircularProgress } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

import { setAccessToken, setOnExpired, USE_MOCK_API } from '@/api/client';
import * as live from '@/api/live-auth';
import * as mock from '@/api/mock';
import type { AdminSession, Permission } from '@/api/types';

export type { LoginStep } from '@/api/live-auth';

type Auth = {
  session: AdminSession | null;
  /** checking the sign-in cookie after a reload */
  restoring: boolean;
  login: (email: string, password: string) => Promise<live.LoginStep>;
  verifyCode: (mfaToken: string, code: string) => Promise<void>;
  enableMfa: (code: string) => Promise<string[]>;
  /** after the recovery codes were saved */
  finishSetup: () => Promise<void>;
  logout: () => void;
  can: (permission: Permission) => boolean;
};

const AuthContext = createContext<Auth | null>(null);

/**
 * Demo mode keeps the session in memory. With the API the access token is in memory and
 * the refresh token is the backend's httpOnly cookie, so a reload signs in again.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [restoring, setRestoring] = useState(!USE_MOCK_API);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (USE_MOCK_API) return;
    setOnExpired(() => setSession(null));
    let alive = true;
    void live.resume().then((s) => {
      if (!alive) return;
      setSession(s);
      setRestoring(false);
    });
    return () => {
      alive = false;
      setOnExpired(null);
    };
  }, []);

  const value: Auth = {
    session,
    restoring,
    login: async (email, password) => {
      if (USE_MOCK_API) {
        const s = await mock.login(email, password);
        setAccessToken(s.token);
        setSession(s);
        return { kind: 'done', session: s };
      }
      const step = await live.login(email, password);
      if (step.kind === 'done') setSession(step.session);
      return step;
    },
    verifyCode: async (mfaToken, code) => setSession(await live.verifyCode(mfaToken, code)),
    enableMfa: (code) => live.enableMfa(code),
    finishSetup: async () => {
      const s = await live.resume();
      if (!s) throw new Error('Please sign in again.');
      setSession(s);
    },
    logout: () => {
      if (!USE_MOCK_API) void live.logout();
      setAccessToken(null);
      setSession(null);
      queryClient.clear();
    },
    can: (permission) => !!session && (session.roles.includes('ADMIN') || session.permissions.includes(permission)),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, restoring } = useAuth();
  const location = useLocation();
  if (restoring) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <CircularProgress aria-label="Signing in" />
      </Box>
    );
  }
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
