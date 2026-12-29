import axios, { AxiosError } from 'axios';

/**
 * HTTP client for the separate Express backend (base URL from VITE_API_URL).
 * When the variable is empty the dashboard runs on the demo data in ./mock.
 */
export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const USE_MOCK_API = !API_URL;

let accessToken: string | null = null;
export function setAccessToken(token: string | null) {
  accessToken = token;
}

export const http = axios.create({ baseURL: `${API_URL}/api/v1`, timeout: 30_000 });

http.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

/** unwraps { data } and turns API errors into readable messages */
export async function request<T>(method: 'get' | 'post' | 'patch' | 'put', url: string, body?: unknown, params?: object): Promise<T> {
  try {
    const res = await http.request<{ data: T }>({ method, url, data: body, params });
    return res.data.data;
  } catch (e) {
    const err = e as AxiosError<{ error?: { message?: string } }>;
    throw new Error(err.response?.data?.error?.message ?? (err.response ? `Request failed (${err.response.status})` : 'Cannot reach the server'));
  }
}
