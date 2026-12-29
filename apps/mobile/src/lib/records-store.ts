import { useSyncExternalStore } from 'react';

import { apiRequest, errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { authStore } from '@/lib/auth-store';
import { sendToStorage, type PickedFile, type UploadInstructions } from '@/lib/credential-upload';
import { records as demoRecords } from '@/lib/mock-data';

/**
 * The patient's medical records (files they uploaded) and the prescriptions
 * doctors issued in the app. Real API: /medical-records and /prescriptions;
 * demo: the sample records, with uploads kept in memory.
 */

export type RecordType = 'LAB_REPORT' | 'IMAGING_REPORT' | 'PRESCRIPTION' | 'DISCHARGE_SUMMARY' | 'OTHER';

export const RECORD_TYPE_LABEL: Record<RecordType, string> = {
  LAB_REPORT: 'Lab report',
  IMAGING_REPORT: 'Imaging',
  PRESCRIPTION: 'Prescription',
  DISCHARGE_SUMMARY: 'Discharge summary',
  OTHER: 'Other',
};

/** an uploaded file (GET /medical-records item) */
export type UploadedRecord = {
  id: string;
  recordType: RecordType;
  title: string;
  /** YYYY-MM-DD… (the date on the paper), or null */
  documentDate: string | null;
  issuingFacility: string | null;
  mimeType: string;
  sizeBytes: number;
  originalName: string | null;
  /** QUARANTINED: still being checked, cannot be opened yet */
  status: 'AVAILABLE' | 'QUARANTINED' | 'PENDING_UPLOAD' | 'REJECTED';
  createdAt: string;
  activeShares?: number;
};

export type PrescriptionItem = {
  id: string;
  medicineName: string;
  strength: string | null;
  dosage: string;
  route: string | null;
  frequency: string;
  duration: string | null;
  instructions: string | null;
};

/** a prescription a doctor issued in the app (GET /prescriptions item) */
export type Prescription = {
  id: string;
  status: 'ISSUED' | 'CANCELLED' | 'DRAFT';
  diagnosis: string | null;
  notes: string | null;
  issuedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  appointmentId: string | null;
  items: PrescriptionItem[];
  doctor: { id: string; fullName: string; registrationNumber: string | null; specialties: string[] };
  patient: { fullName: string; age: number | null; sex: string | null };
};

const enc = encodeURIComponent;

const DEMO_TYPE = { report: 'LAB_REPORT', imaging: 'IMAGING_REPORT', prescription: 'PRESCRIPTION' } as const;
/** the sample records, as the server would send them ("12 Dec 2026" → 2026-12-12) */
function demoList(): UploadedRecord[] {
  return demoRecords.map((r) => ({
    id: r.id,
    recordType: DEMO_TYPE[r.kind],
    title: r.title,
    documentDate: new Date(`${r.date} 12:00 UTC`).toISOString().slice(0, 10),
    issuingFacility: r.source,
    mimeType: r.kind === 'imaging' ? 'image/jpeg' : 'application/pdf',
    sizeBytes: 240_000,
    originalName: null,
    status: 'AVAILABLE',
    createdAt: new Date(`${r.date} 12:00 UTC`).toISOString(),
  }));
}

type State = {
  records: UploadedRecord[];
  prescriptions: Prescription[];
  loading: boolean;
  error: string | null;
};

let state: State = { records: USE_MOCK_API ? demoList() : [], prescriptions: [], loading: false, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

async function load() {
  if (USE_MOCK_API) return;
  set({ loading: true, error: null });
  try {
    const [records, prescriptions] = await Promise.all([
      apiRequest<{ items: UploadedRecord[] }>('GET', '/medical-records?pageSize=100'),
      apiRequest<{ items: Prescription[] }>('GET', '/prescriptions?pageSize=100'),
    ]);
    set({ records: records.items, prescriptions: prescriptions.items, loading: false });
  } catch (err) {
    set({ loading: false, error: errorMessage(err) });
  }
}

if (!USE_MOCK_API) {
  let signedInAs: string | null = null;
  authStore.subscribe(() => {
    const { server, role } = authStore.get();
    const who = server && role === 'patient' && server.patient ? server.me.id : null;
    if (who === signedInAs) return;
    signedInAs = who;
    set({ records: [], prescriptions: [], error: null });
    if (who) void load();
  });
}

export type NewRecord = { recordType: RecordType; title: string; documentDate?: string; issuingFacility?: string };

export const recordsStore = {
  get: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  reload: load,
  /** change one record in the list (e.g. its share count after sharing) */
  patch: (id: string, change: Partial<UploadedRecord>) =>
    set({ records: state.records.map((r) => (r.id === id ? { ...r, ...change } : r)) }),
  /**
   * Upload in three steps: the server reserves the record and signs an upload →
   * the file goes straight to storage → the server checks it (real type, size).
   * Resolves to the record, or an error message.
   */
  upload: async (meta: NewRecord, file: PickedFile): Promise<UploadedRecord | string> => {
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 900));
      const now = new Date().toISOString();
      const rec: UploadedRecord = {
        id: `r_${Date.now().toString(36)}`,
        ...meta,
        documentDate: meta.documentDate ?? null,
        issuingFacility: meta.issuingFacility ?? null,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        originalName: file.name,
        status: 'AVAILABLE',
        createdAt: now,
      };
      set({ records: [rec, ...state.records] });
      return rec;
    }
    try {
      const { recordId, upload } = await apiRequest<{ recordId: string; upload: UploadInstructions }>('POST', '/medical-records/upload-signature', {
        ...meta,
        fileName: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
      });
      await sendToStorage(upload, file);
      const rec = await apiRequest<UploadedRecord & { duplicateOf: string | null }>('POST', `/medical-records/${enc(recordId)}/complete-upload`);
      set({ records: [rec, ...state.records.filter((r) => r.id !== rec.id)] });
      return rec;
    } catch (err) {
      return errorMessage(err);
    }
  },
  /** a short-lived link to open the file (demo: none) */
  fileUrl: async (id: string): Promise<{ url: string } | string> => {
    if (USE_MOCK_API) return 'Demo records have no file to open.';
    try {
      return await apiRequest<{ url: string }>('GET', `/medical-records/${enc(id)}/download-url`);
    } catch (err) {
      return errorMessage(err);
    }
  },
  rename: async (id: string, title: string): Promise<string | null> => {
    if (!USE_MOCK_API) {
      try {
        const rec = await apiRequest<UploadedRecord>('PATCH', `/medical-records/${enc(id)}`, { title });
        set({ records: state.records.map((r) => (r.id === id ? { ...r, ...rec } : r)) });
        return null;
      } catch (err) {
        return errorMessage(err);
      }
    }
    set({ records: state.records.map((r) => (r.id === id ? { ...r, title } : r)) });
    return null;
  },
  remove: async (id: string): Promise<string | null> => {
    if (!USE_MOCK_API) {
      try {
        await apiRequest<void>('DELETE', `/medical-records/${enc(id)}`);
      } catch (err) {
        return errorMessage(err);
      }
    }
    set({ records: state.records.filter((r) => r.id !== id) });
    return null;
  },
  /** one prescription, fresh from the server */
  prescription: async (id: string): Promise<Prescription | string> => {
    if (USE_MOCK_API) return state.prescriptions.find((p) => p.id === id) ?? 'Prescription not found.';
    try {
      const p = await apiRequest<Prescription>('GET', `/prescriptions/${enc(id)}`);
      set({ prescriptions: state.prescriptions.some((x) => x.id === id) ? state.prescriptions.map((x) => (x.id === id ? p : x)) : [p, ...state.prescriptions] });
      return p;
    } catch (err) {
      return errorMessage(err);
    }
  },
};

export function useRecords() {
  return useSyncExternalStore(recordsStore.subscribe, recordsStore.get, recordsStore.get);
}

/** "12 Dec 2026" for a YYYY-MM-DD or ISO date */
export function shortDate(iso: string | null) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Dhaka' }).format(new Date(iso.length === 10 ? `${iso}T06:00:00Z` : iso));
}
