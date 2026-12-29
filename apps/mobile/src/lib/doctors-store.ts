import { useEffect, useSyncExternalStore } from 'react';

import { apiRequest, errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { doctors as demoDoctors, type Doctor } from '@/lib/mock-data';

/**
 * Doctors and their bookable sessions. With the real API they come from
 * GET /doctors, GET /doctors/:id and GET /doctors/:id/availability and are kept
 * here so every screen shows the same data; with the demo they are the sample doctors.
 */

/** GET /doctors item */
export type ApiDoctor = {
  id: string;
  fullName: string;
  bio: string | null;
  experienceYears: number | null;
  consultationFee: string | null;
  onlineFee: string | null;
  registrationNumber: string | null;
  specialistDegree: string | null;
  sessionTypes: ('IN_PERSON' | 'ONLINE')[];
  rating: { average: number | null; count: number };
  languages: string[];
  specialties: { id: string; name: string; nameBn: string | null }[];
  clinics: { id: string; name: string; city: string | null }[];
};

/** one session on one day, from GET /doctors/:id/availability */
export type ApiSession = {
  id: string;
  type: 'IN_PERSON' | 'ONLINE';
  date: string;
  startTime: string;
  endTime: string;
  startsAt: string;
  endsAt: string;
  maxPatients: number;
  booked: number;
  left: number;
  closed: 'OVER' | 'TOO_FAR' | 'DOCTOR_AWAY' | 'FULL' | null;
  mine?: boolean;
};

const initialsOf = (name: string) => {
  const parts = name.replace(/^dr\.?\s+/i, '').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || 'DR';
};

const LANGUAGE_NAMES: Record<string, string> = { bn: 'Bangla', en: 'English', hi: 'Hindi', ar: 'Arabic' };

/** the backend doctor in the shape the screens use */
export function toDoctor(d: ApiDoctor): Doctor {
  const clinic = d.clinics[0];
  const online = d.sessionTypes.includes('ONLINE');
  return {
    id: d.id,
    name: d.fullName,
    specialty: d.specialties[0]?.name ?? 'General medicine',
    specialtyIds: d.specialties.map((s) => s.id),
    hospital: clinic ? [clinic.name, clinic.city].filter(Boolean).join(', ') : online ? 'Online consultations' : '',
    experienceYears: d.experienceYears ?? 0,
    rating: d.rating.average ?? 0,
    reviews: d.rating.count,
    fee: Number(d.consultationFee ?? 0),
    nextSlot: '',
    video: online,
    clinicVisits: d.sessionTypes.includes('IN_PERSON'),
    initials: initialsOf(d.fullName),
    bmdc: d.registrationNumber ?? '',
    qualifications: d.specialistDegree ? [d.specialistDegree] : [],
    languages: d.languages.map((l) => LANGUAGE_NAMES[l.trim().toLowerCase()] ?? l.trim()),
    about: d.bio ?? '',
    services: [],
    ...(online ? { videoFee: Number(d.onlineFee ?? d.consultationFee ?? 0) } : {}),
  };
}

type State = {
  /** every doctor seen so far, by id */
  byId: Record<string, Doctor>;
  /** sessions per doctor and day, with when they were fetched */
  sessions: Record<string, { days: Record<string, ApiSession[]>; at: number }>;
  /** doctors whose details or sessions are being fetched, or failed */
  loading: Record<string, boolean>;
  errors: Record<string, string>;
};

let state: State = {
  byId: USE_MOCK_API ? Object.fromEntries(demoDoctors.map((d) => [d.id, d])) : {},
  sessions: {},
  loading: {},
  errors: {},
};
const listeners = new Set<() => void>();
const set = (patch: (s: State) => Partial<State>) => {
  state = { ...state, ...patch(state) };
  listeners.forEach((l) => l());
};

const enc = encodeURIComponent;

/** keep doctors met elsewhere (in an appointment, the doctor match) so their names show at once */
export function rememberDoctors(list: Doctor[]) {
  const fresh = list.filter((d) => !state.byId[d.id]);
  if (!fresh.length) return;
  set((s) => ({ byId: { ...s.byId, ...Object.fromEntries(fresh.map((d) => [d.id, d])) } }));
}

/** a doctor known only by name and specialty (from an appointment) until their profile is fetched */
export function sketchDoctor(id: string, name: string, specialty?: string): Doctor {
  return {
    id,
    name,
    specialty: specialty ?? '',
    hospital: '',
    experienceYears: 0,
    rating: 0,
    reviews: 0,
    fee: 0,
    nextSlot: '',
    video: false,
    initials: initialsOf(name),
    bmdc: '',
    qualifications: [],
    languages: [],
    about: '',
    services: [],
  };
}

/** a doctor already known, outside React */
export const getDoctor = (id: string | undefined): Doctor | undefined => (id ? state.byId[id] : undefined);

/** the sessions fetched for a doctor, outside React (empty until loaded) */
export const cachedSessions = (doctorId: string) => state.sessions[doctorId]?.days ?? {};

export const doctorsStore = {
  get: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** GET /doctors */
  search: async (q: string, specialtyId?: string): Promise<Doctor[]> => {
    if (USE_MOCK_API) return demoDoctors;
    const params = new URLSearchParams({ pageSize: '50' });
    if (q.trim()) params.set('q', q.trim());
    if (specialtyId) params.set('specialtyId', specialtyId);
    const page = await apiRequest<{ items: ApiDoctor[] }>('GET', `/doctors?${params}`);
    const list = page.items.map(toDoctor);
    // a search result has no fresh detail fields: keep what a detail fetch already gave
    set((s) => ({ byId: { ...s.byId, ...Object.fromEntries(list.map((d) => [d.id, { ...s.byId[d.id], ...d }])) } }));
    return list;
  },
  /** GET /doctors/:id */
  load: async (id: string) => {
    if (USE_MOCK_API) return;
    set((s) => ({ loading: { ...s.loading, [id]: true } }));
    try {
      const d = toDoctor(await apiRequest<ApiDoctor>('GET', `/doctors/${enc(id)}`));
      set((s) => {
        const { [id]: _e, ...errors } = s.errors;
        return { byId: { ...s.byId, [id]: d }, loading: { ...s.loading, [id]: false }, errors };
      });
    } catch (err) {
      set((s) => ({ loading: { ...s.loading, [id]: false }, errors: { ...s.errors, [id]: errorMessage(err) } }));
    }
  },
  /** GET /doctors/:id/availability: the next 7 days' sessions, with places left */
  loadSessions: async (doctorId: string) => {
    if (USE_MOCK_API) return;
    const key = `s:${doctorId}`;
    set((s) => ({ loading: { ...s.loading, [key]: true } }));
    try {
      const res = await apiRequest<{ days: { date: string; sessions: ApiSession[] }[] }>(
        'GET',
        `/doctors/${enc(doctorId)}/availability?days=7`,
      );
      const days = Object.fromEntries(res.days.map((d) => [d.date, d.sessions]));
      set((s) => {
        const { [key]: _e, ...errors } = s.errors;
        return { sessions: { ...s.sessions, [doctorId]: { days, at: Date.now() } }, loading: { ...s.loading, [key]: false }, errors };
      });
    } catch (err) {
      set((s) => ({ loading: { ...s.loading, [key]: false }, errors: { ...s.errors, [key]: errorMessage(err) } }));
    }
  },
};

function useDoctorsState() {
  return useSyncExternalStore(doctorsStore.subscribe, doctorsStore.get, doctorsStore.get);
}

/** one doctor: from what is known, fetched once when the screen opens (real API) */
export function useDoctor(id: string | undefined) {
  const s = useDoctorsState();
  useEffect(() => {
    if (id && !USE_MOCK_API) void doctorsStore.load(id);
  }, [id]);
  const doctor = id ? s.byId[id] : undefined;
  return {
    doctor,
    loading: !!id && !doctor && (s.loading[id] ?? !USE_MOCK_API),
    error: id && !doctor ? (s.errors[id] ?? null) : null,
  };
}

/**
 * A doctor's sessions for the next 7 days, fetched when the screen opens and again
 * whenever `refreshKey` changes (e.g. after a booking). The demo computes them itself.
 */
export function useDoctorSessions(doctorId: string | undefined, refreshKey?: unknown) {
  const s = useDoctorsState();
  useEffect(() => {
    if (doctorId && !USE_MOCK_API) void doctorsStore.loadSessions(doctorId);
  }, [doctorId, refreshKey]);
  if (USE_MOCK_API || !doctorId) return { loading: false, error: null as string | null, version: 0 };
  const entry = s.sessions[doctorId];
  return {
    loading: !entry && (s.loading[`s:${doctorId}`] ?? true),
    error: s.errors[`s:${doctorId}`] ?? null,
    /** changes when new sessions arrive: use it to recompute */
    version: entry?.at ?? 0,
  };
}

/** a doctor already known (from the list, a profile or an appointment), without fetching: for lists */
export function useKnownDoctor(id: string | undefined) {
  const s = useDoctorsState();
  return id ? s.byId[id] : undefined;
}

/** every doctor seen so far, by id */
export function useKnownDoctors() {
  return useDoctorsState().byId;
}
