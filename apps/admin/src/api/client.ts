import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

/**
 * HTTP client for the separate Express backend (base URL from VITE_API_URL).
 * When the variable is empty the dashboard runs on the demo data in ./mock.
 *
 * The access token lives in memory only. The refresh token is the backend's httpOnly
 * cookie (path /api/v1/auth), so a reload signs in again with POST /auth/refresh.
 */
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const USE_MOCK_API = !API_URL;

let accessToken: string | null = null;
export function setAccessToken(token: string | null) {
  accessToken = token;
}

/** an API error with the backend's code (e.g. MFA_REQUIRED, PERMISSION_REQUIRED) */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const http = axios.create({ baseURL: `${API_URL}/api/v1`, timeout: 30_000, withCredentials: true });

http.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

/** what to do when the sign-in can no longer be refreshed; set by the auth provider */
let onExpired: (() => void) | null = null;
export function setOnExpired(fn: (() => void) | null) {
  onExpired = fn;
}

/** one refresh at a time, shared by every request that hit a 401 */
let refreshing: Promise<string | null> | null = null;
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= http
    .post<{ data: { accessToken: string } }>('/auth/refresh', {})
    .then((r) => {
      setAccessToken(r.data.data.accessToken);
      return r.data.data.accessToken;
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

const NO_RETRY = /\/auth\/(login|refresh|mfa\/verify|logout)$/;

http.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
  if (error.response?.status !== 401 || !config || config._retried || NO_RETRY.test(config.url ?? '')) throw error;
  config._retried = true;
  const token = await refreshAccessToken();
  if (!token) {
    onExpired?.();
    throw error;
  }
  config.headers.Authorization = `Bearer ${token}`;
  return http.request(config);
});

type Method = 'get' | 'post' | 'patch' | 'put' | 'delete';

/** unwraps { data } and turns API errors into readable messages */
export async function request<T>(method: Method, url: string, body?: unknown, params?: object): Promise<T> {
  try {
    const res = await http.request<{ data: T }>({ method, url, data: body, params });
    return res.data.data;
  } catch (e) {
    const err = e as AxiosError<{ error?: { code?: string; message?: string; details?: unknown } }>;
    const apiErr = err.response?.data?.error;
    throw new ApiError(
      err.response?.status ?? 0,
      apiErr?.code ?? (err.response ? 'HTTP_ERROR' : 'NETWORK_ERROR'),
      apiErr?.message ?? (err.response ? `Request failed (${err.response.status})` : 'Cannot reach the server'),
      apiErr?.details,
    );
  }
}

type Page<T> = { items: T[]; meta: { total: number } };

/** every page of a list endpoint (100 per page), up to `max` rows */
export async function requestAll<T>(url: string, params: object = {}, max = 500): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; out.length < max; page++) {
    const r = await request<Page<T>>('get', url, undefined, { ...params, page, pageSize: 100 });
    out.push(...r.items);
    if (r.items.length < 100 || out.length >= r.meta.total) break;
  }
  return out;
}
