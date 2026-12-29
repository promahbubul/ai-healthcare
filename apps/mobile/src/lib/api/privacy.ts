/**
 * The patient's own data rights (`/me/export`, `/me/deletion-request`).
 * In demo mode the deletion request is kept in memory only.
 */
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { ApiError, apiRequest, USE_MOCK_API } from './client';

export type DeletionRequest = {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED' | 'CANCELLED';
  reason: string | null;
  requestedAt: string;
  processedAt: string | null;
};

let demoRequest: DeletionRequest | null = null;

/** download everything the server holds about me as a JSON file and open the share sheet */
async function exportMyData(): Promise<void> {
  const data = USE_MOCK_API
    ? { exportVersion: 1, note: 'Demo data: connect the app to the server to download your real records.' }
    : await apiRequest<unknown>('GET', '/me/export');
  const day = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `my-health-data-${day}.json`);
  if (file.exists) file.delete();
  file.create();
  await file.write(JSON.stringify(data, null, 2));
  if (!(await Sharing.isAvailableAsync())) throw new ApiError(0, 'SHARE_UNAVAILABLE', 'Sharing files is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save or send your data', UTI: 'public.json' });
}

export const privacyApi = {
  exportMyData,

  deletionRequest: async (): Promise<DeletionRequest | null> =>
    USE_MOCK_API ? demoRequest : apiRequest<DeletionRequest | null>('GET', '/me/deletion-request'),

  requestDeletion: async (password: string, reason?: string): Promise<DeletionRequest> => {
    if (!USE_MOCK_API) {
      return apiRequest<DeletionRequest>('POST', '/me/deletion-request', { password, ...(reason ? { reason } : {}) });
    }
    demoRequest = { id: 'demo', status: 'PENDING', reason: reason ?? null, requestedAt: new Date().toISOString(), processedAt: null };
    return demoRequest;
  },

  cancelDeletion: async (): Promise<void> => {
    if (!USE_MOCK_API) {
      await apiRequest('DELETE', '/me/deletion-request');
      return;
    }
    demoRequest = null;
  },
};
