/**
 * HTTP client for the separate backend (base URL from EXPO_PUBLIC_API_URL).
 * When the variable is not set the app uses the demo data in ./mock.
 */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
export const USE_MOCK_API = !API_URL;

const TIMEOUT_MS = 60_000; // AI endpoints can take a while

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

let accessToken: string | null = null;
/** set by ./session after sign-in and every refresh */
export function setAccessToken(token: string | null) {
  accessToken = token;
}

/**
 * What to do when a request is refused for an expired sign-in: ./session refreshes
 * the tokens; the auth store signs the user out when that fails. Set by the auth store.
 */
let sessionHooks: { refresh: () => Promise<'ok' | 'expired' | 'offline'>; onExpired: () => void } | null = null;
export function setSessionHooks(hooks: typeof sessionHooks) {
  sessionHooks = hooks;
}

/** sign-in endpoints answer 401 for a wrong password: never refresh-and-retry those */
const NO_REFRESH = /^\/auth\/(login|register|verify-otp|resend-otp|refresh|forgot-password|reset-password|mfa\/verify)\b/;

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export async function apiRequest<T>(method: Method, path: string, body?: unknown, retried = false): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your internet connection.');
  } finally {
    clearTimeout(timer);
  }

  const json = (await res.json().catch(() => null)) as
    | { data?: T; error?: { code?: string; message?: string; details?: unknown } }
    | null;
  if (res.status === 401 && !retried && sessionHooks && !NO_REFRESH.test(path)) {
    const refreshed = await sessionHooks.refresh();
    if (refreshed === 'ok') return apiRequest<T>(method, path, body, true);
    if (refreshed === 'expired') sessionHooks.onExpired();
  }
  if (!res.ok) {
    throw new ApiError(
      res.status,
      json?.error?.code ?? 'HTTP_ERROR',
      json?.error?.message ?? 'Something went wrong. Please try again.',
      json?.error?.details,
    );
  }
  return json?.data as T;
}

/** Message to show the user for any thrown error. */
export function errorMessage(err: unknown) {
  if (err instanceof ApiError) {
    if (err.code === 'RATE_LIMITED') return 'Too many requests. Please wait a minute and try again.';
    if (err.code === 'AI_UNAVAILABLE' || err.code === 'AI_BUSY') return 'The AI service is busy. Please try again shortly.';
    return err.message;
  }
  return 'Something went wrong. Please try again.';
}

export const isNotFound = (err: unknown) => err instanceof ApiError && err.status === 404;
