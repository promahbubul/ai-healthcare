import { useEffect, useSyncExternalStore } from 'react';

import { apiRequest, USE_MOCK_API } from '@/lib/api/client';

/**
 * Public settings the admin sets on the server (`GET /config`): support contacts and the
 * emergency number. Fetched once per app start; falls back to 999 and no helpline.
 */
export type AppConfig = {
  support: { email: string | null; phone: string | null };
  emergencyHotline: string;
};

const fallback: AppConfig = { support: { email: null, phone: null }, emergencyHotline: '999' };

let state: AppConfig = fallback;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function load() {
  if (USE_MOCK_API || loading) return;
  loading = apiRequest<Partial<AppConfig>>('GET', '/config')
    .then((c) => {
      state = {
        support: { email: c.support?.email || null, phone: c.support?.phone || null },
        emergencyHotline: c.emergencyHotline || fallback.emergencyHotline,
      };
      listeners.forEach((l) => l());
    })
    .catch(() => {
      loading = null; // try again next time a screen asks
    });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const get = () => state;

export const appConfig = { get, load };

export function useAppConfig() {
  useEffect(load, []);
  return useSyncExternalStore(subscribe, get, get);
}
