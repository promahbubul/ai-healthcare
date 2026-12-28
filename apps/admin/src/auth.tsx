import { createContext, useContext, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';

import { setAccessToken } from '@/api/client';
import { api } from '@/api/endpoints';
import type { AdminSession } from '@/api/types';

type Auth = {
  session: AdminSession | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<Auth | null>(null);

/**
 * Session is kept in memory only, so a reload or a closed tab signs the admin out.
 * TODO: with the real API use an httpOnly refresh cookie and MFA for admins (readme §3.1).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AdminSession | null>(null);

  const value: Auth = {
    session,
    login: async (email, password) => {
      const s = await api.login(email, password);
      setAccessToken(s.token);
      setSession(s);
    },
    logout: () => {
      setAccessToken(null);
      setSession(null);
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const location = useLocation();
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
