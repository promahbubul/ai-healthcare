import { ApiError, refreshAccessToken, request, setAccessToken } from './client';
import { setCurrentStaff } from './live';
import type { AdminSession, Permission, StaffRole } from './types';

/**
 * Staff sign-in on the real API. Administrators must use two-factor sign-in:
 * a password alone gives a session that the admin API refuses (MFA_REQUIRED),
 * so the dashboard either asks for the code or walks through the first setup.
 */
export type LoginStep =
  | { kind: 'done'; session: AdminSession }
  | { kind: 'code'; mfaToken: string }
  | { kind: 'setup'; secret: string; otpauthUrl: string };

type LoginResult =
  | { mfaRequired: true; mfaToken: string }
  | { mfaRequired?: false; accessToken: string; mustChangePassword: boolean; mustAcceptTerms: boolean };

type Me = { id: string; fullName: string; email: string | null; phone: string | null; roles: string[] };

/** who is signed in and what they may open; throws when this is not a staff account */
export async function loadSession(token: string): Promise<AdminSession> {
  const [me, access] = await Promise.all([
    request<Me>('get', '/auth/me'),
    request<{ roles: StaffRole[]; permissions: Permission[] }>('get', '/admin/roles/me'),
  ]);
  setCurrentStaff(me.id);
  return { name: me.fullName, email: me.email ?? me.phone ?? '', token, roles: access.roles, permissions: access.permissions };
}

async function afterTokens(token: string): Promise<LoginStep> {
  setAccessToken(token);
  try {
    return { kind: 'done', session: await loadSession(token) };
  } catch (e) {
    if (e instanceof ApiError && e.code === 'MFA_REQUIRED') {
      const setup = await request<{ secret: string; otpauthUrl: string }>('post', '/auth/mfa/setup');
      return { kind: 'setup', ...setup };
    }
    await logout();
    if (e instanceof ApiError && e.status === 403) throw new Error('This account cannot use the admin console.');
    throw e;
  }
}

export async function login(email: string, password: string): Promise<LoginStep> {
  const r = await request<LoginResult>('post', '/auth/login', { identifier: email.trim(), password });
  if (r.mfaRequired) return { kind: 'code', mfaToken: r.mfaToken };
  if (r.mustChangePassword) {
    await logout();
    throw new Error('Set a new password in the app (or with “Forgot password”) before signing in here.');
  }
  return afterTokens(r.accessToken);
}

/** the 6-digit code from the authenticator app, or a recovery code */
export async function verifyCode(mfaToken: string, code: string): Promise<AdminSession> {
  const r = await request<{ accessToken: string }>('post', '/auth/mfa/verify', { mfaToken, code: code.trim() });
  setAccessToken(r.accessToken);
  return loadSession(r.accessToken);
}

/** first setup: the code proves the app works; returns the one-time recovery codes */
export async function enableMfa(code: string): Promise<string[]> {
  const r = await request<{ recoveryCodes: string[] }>('post', '/auth/mfa/enable', { code: code.trim() });
  return r.recoveryCodes;
}

/** after setup the session counts as verified; a fresh token carries that */
export async function resume(): Promise<AdminSession | null> {
  const token = await refreshAccessToken();
  if (!token) return null;
  try {
    return await loadSession(token);
  } catch {
    setAccessToken(null);
    return null;
  }
}

export async function logout() {
  try {
    await request('post', '/auth/logout');
  } catch {
    // already signed out
  }
  setAccessToken(null);
}
