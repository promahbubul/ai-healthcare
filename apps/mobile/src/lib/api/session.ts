/**
 * Sign-in tokens. The access token lives only in memory; the refresh token is
 * kept in the device's secure storage (Keychain / Keystore) so the app stays
 * signed in after a restart. On the web there is no secure storage, so it is
 * kept for the open tab only.
 */
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { API_URL, setAccessToken } from './client';

const KEY = 'ahc.refreshToken';
const onWeb = Platform.OS === 'web';
let refreshToken: string | null = null;

export type Tokens = { accessToken: string; refreshToken: string };

export async function saveTokens(t: Tokens) {
  setAccessToken(t.accessToken);
  refreshToken = t.refreshToken;
  if (!onWeb) await SecureStore.setItemAsync(KEY, t.refreshToken).catch(() => undefined);
}

export async function clearTokens() {
  setAccessToken(null);
  refreshToken = null;
  if (!onWeb) await SecureStore.deleteItemAsync(KEY).catch(() => undefined);
}

/** the refresh token saved on the device by an earlier sign-in, if any */
export async function storedRefreshToken() {
  if (refreshToken) return refreshToken;
  if (onWeb) return null;
  refreshToken = await SecureStore.getItemAsync(KEY).catch(() => null);
  return refreshToken;
}

export type RefreshResult = 'ok' | 'expired' | 'offline';
let inFlight: Promise<RefreshResult> | null = null;

/**
 * New tokens from the refresh token. Several requests failing at once share one
 * refresh (the backend rotates the refresh token, so a second use would fail).
 * 'expired' means the user must sign in again; 'offline' that the server could not be reached.
 */
export function refreshSession(): Promise<RefreshResult> {
  inFlight ??= (async () => {
    const token = await storedRefreshToken();
    if (!token) return 'expired';
    try {
      const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: token }),
      });
      if (res.status === 401 || res.status === 403) {
        await clearTokens();
        return 'expired';
      }
      if (!res.ok) return 'offline';
      const json = (await res.json()) as { data: Tokens };
      await saveTokens(json.data);
      return 'ok';
    } catch {
      return 'offline'; // keep the saved token for the next try
    }
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}
