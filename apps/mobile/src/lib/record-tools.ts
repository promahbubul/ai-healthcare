import { apiRequest, USE_MOCK_API } from '@/lib/api/client';
import { recordsStore } from '@/lib/records-store';

/**
 * Per-record tools: sharing a file with a doctor (POST /medical-records/:id/share,
 * GET .../shares, DELETE .../share/:shareId) and the AI explanation of a lab report
 * (GET .../explanation, POST .../explain). Demo: kept in memory, with a sample explanation.
 */

const enc = encodeURIComponent;

export type RecordShare = {
  id: string;
  doctor: { id: string | null; fullName: string };
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  active: boolean;
};

export type LabFlag = 'LOW' | 'NORMAL' | 'HIGH' | 'ABNORMAL' | 'UNKNOWN';

export type ReportExplanation = {
  language: 'EN' | 'BN';
  isLabReport: boolean;
  legibility: 'CLEAR' | 'PARTIAL' | 'UNREADABLE';
  tests: { name: string; value: string; unit: string; referenceRange: string; flag: LabFlag; meaning: string }[];
  summary: string;
  questionsForDoctor: string[];
  seeDoctorSoon: boolean;
  urgentNote: string;
  explainedAt: string;
  cached: boolean;
  disclaimer: string;
};

const demoShares = new Map<string, RecordShare[]>();
const demoExplained = new Map<string, ReportExplanation>();

const countActive = (list: RecordShare[]) => list.filter((s) => s.active).length;

const DEMO_EXPLANATION = (lang: 'EN' | 'BN'): ReportExplanation => ({
  language: lang,
  isLabReport: true,
  legibility: 'CLEAR',
  tests: [
    {
      name: 'Haemoglobin (Hb)',
      value: '11.2',
      unit: 'g/dL',
      referenceRange: '12.0 - 15.5',
      flag: 'LOW',
      meaning: 'Haemoglobin carries oxygen in your blood. This is a little below the range printed on the report.',
    },
    {
      name: 'White blood cells (WBC)',
      value: '7,800',
      unit: '/cumm',
      referenceRange: '4,000 - 11,000',
      flag: 'NORMAL',
      meaning: 'These cells fight infection. Your count is within the printed range.',
    },
    {
      name: 'Platelets',
      value: '2,50,000',
      unit: '/cumm',
      referenceRange: '1,50,000 - 4,50,000',
      flag: 'NORMAL',
      meaning: 'Platelets help blood clot. Your count is within the printed range.',
    },
  ],
  summary:
    'Most results are within the printed ranges. Haemoglobin is slightly low, which is common and has many possible reasons. Your doctor will look at it together with how you feel and your history.',
  questionsForDoctor: ['Why might my haemoglobin be low?', 'Should I repeat this test, and when?'],
  seeDoctorSoon: false,
  urgentNote: '',
  explainedAt: new Date().toISOString(),
  cached: false,
  disclaimer: 'This is general health information, not a diagnosis. Please see a doctor for advice about your situation.',
});

/** consent management: one doctor and the records they can see */
export type DoctorAccess = {
  doctor: { id: string | null; fullName: string; specialty: string | null };
  since: string;
  records: { shareId: string; recordId: string; title: string; recordType: string; expiresAt: string | null; createdAt: string }[];
};

export const recordTools = {
  /** every doctor who can see any of the patient's records now */
  allShares: async (): Promise<DoctorAccess[]> => {
    if (!USE_MOCK_API) return apiRequest<DoctorAccess[]>('GET', '/medical-records/shares');
    const titles = new Map(recordsStore.get().records.map((r) => [r.id, r]));
    const byDoctor = new Map<string, DoctorAccess>();
    for (const [recordId, list] of demoShares) {
      for (const s of list.filter((x) => x.active)) {
        const key = s.doctor.id ?? s.doctor.fullName;
        const entry = byDoctor.get(key) ?? { doctor: { ...s.doctor, specialty: null }, since: s.createdAt, records: [] };
        if (s.createdAt < entry.since) entry.since = s.createdAt;
        const rec = titles.get(recordId);
        entry.records.push({ shareId: s.id, recordId, title: rec?.title ?? 'Record', recordType: rec?.recordType ?? 'OTHER', expiresAt: s.expiresAt, createdAt: s.createdAt });
        byDoctor.set(key, entry);
      }
    }
    return [...byDoctor.values()];
  },

  /** stop sharing every record with one doctor */
  revokeDoctor: async (doctorId: string): Promise<void> => {
    if (USE_MOCK_API) {
      const at = new Date().toISOString();
      for (const [recordId, list] of demoShares) {
        const next = list.map((s) => (s.active && s.doctor.id === doctorId ? { ...s, active: false, revokedAt: at } : s));
        demoShares.set(recordId, next);
        recordsStore.patch(recordId, { activeShares: countActive(next) });
      }
      return;
    }
    await apiRequest('POST', '/medical-records/shares/revoke', { doctorId });
    await recordsStore.reload();
  },

  shares: async (recordId: string): Promise<RecordShare[]> =>
    USE_MOCK_API ? (demoShares.get(recordId) ?? []) : apiRequest<RecordShare[]>('GET', `/medical-records/${enc(recordId)}/shares`),

  share: async (recordId: string, doctor: { id: string; name: string }, days: number): Promise<RecordShare[]> => {
    if (USE_MOCK_API) {
      const now = new Date();
      const list = (demoShares.get(recordId) ?? []).filter((s) => !(s.active && s.doctor.id === doctor.id));
      const next = [
        { id: `s_${now.getTime().toString(36)}`, doctor: { id: doctor.id, fullName: doctor.name }, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + days * 86_400_000).toISOString(), revokedAt: null, active: true },
        ...list,
      ];
      demoShares.set(recordId, next);
      recordsStore.patch(recordId, { activeShares: countActive(next) });
      return next;
    }
    await apiRequest('POST', `/medical-records/${enc(recordId)}/share`, { doctorId: doctor.id, expiresInDays: days });
    const list = await recordTools.shares(recordId);
    recordsStore.patch(recordId, { activeShares: countActive(list) });
    return list;
  },

  revoke: async (recordId: string, shareId: string): Promise<RecordShare[]> => {
    if (USE_MOCK_API) {
      const at = new Date().toISOString();
      const next = (demoShares.get(recordId) ?? []).map((s) => (s.id === shareId ? { ...s, revokedAt: at, active: false } : s));
      demoShares.set(recordId, next);
      recordsStore.patch(recordId, { activeShares: countActive(next) });
      return next;
    }
    await apiRequest<void>('DELETE', `/medical-records/${enc(recordId)}/share/${enc(shareId)}`);
    const list = await recordTools.shares(recordId);
    recordsStore.patch(recordId, { activeShares: countActive(list) });
    return list;
  },

  /** the kept explanation, or null if the report was never explained */
  explanation: async (recordId: string): Promise<ReportExplanation | null> => {
    if (USE_MOCK_API) return demoExplained.get(recordId) ?? null;
    try {
      return await apiRequest<ReportExplanation>('GET', `/medical-records/${enc(recordId)}/explanation`);
    } catch (err) {
      if ((err as { status?: number }).status === 404) return null;
      throw err;
    }
  },

  explain: async (recordId: string, language: 'bn' | 'en', refresh = false): Promise<ReportExplanation> => {
    const lang = language === 'bn' ? 'BN' : 'EN';
    if (USE_MOCK_API) {
      await new Promise((r) => setTimeout(r, 1200));
      const e = DEMO_EXPLANATION(lang);
      demoExplained.set(recordId, { ...e, cached: true });
      return e;
    }
    return apiRequest<ReportExplanation>('POST', `/medical-records/${enc(recordId)}/explain`, { language: lang, ...(refresh ? { refresh } : {}) });
  },
};
