import { useSyncExternalStore } from 'react';

import { accountApi, type Me, type PatientPatch, type ServerPatient } from '@/lib/api/account';
import { ApiError, apiRequest, errorMessage, setSessionHooks, USE_MOCK_API } from '@/lib/api/client';
import { clearTokens, refreshSession, saveTokens, storedRefreshToken } from '@/lib/api/session';
import { demoReadings, newReadingId, readingsOf, type NewReading, type Reading, type SugarContext } from '@/lib/health';
import { TERMS_VERSION } from '@/lib/legal';
import { patient, todaysMedications, type Medication } from '@/lib/mock-data';
import { settingsStore } from '@/lib/settings-store';

/**
 * Who is signed in. With EXPO_PUBLIC_API_URL set it uses the backend (`/auth`,
 * `/patients/me`; tokens in ./api/session); without it, a demo "server" in memory.
 */
export const DEMO_OTP = '123456';
/** demo account that exists from the start */
export const DEMO_ACCOUNT = { phone: '+8801712345678', password: 'Health123' };
/** demo verified doctor (Dr. Farhana Akter) */
export const DEMO_DOCTOR_ACCOUNT = { phone: '+8801812345678', password: 'Doctor123' };
/** A doctor an admin added in person: signs in with the temporary password and must choose their own, then accept the terms. */
export const DEMO_WALKIN_DOCTOR = { phone: '+8801612345678', password: 'Temp1234' };
/** Terms of service and privacy policy version (backend TERMS_VERSION; sent to POST /auth/accept-terms). */
export { TERMS_VERSION };

/** Patient or doctor: decides which tabs the app shows (backend roles PATIENT / DOCTOR). */
export type Role = 'patient' | 'doctor';

export type Gender = 'male' | 'female' | 'other';

export type Registration = {
  fullName: string;
  dob: string; // DD/MM/YYYY
  gender: Gender;
  email?: string;
};

export type OtpMode = 'login' | 'register' | 'reset';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'] as const;

export type MedicalInfo = {
  allergies: string[];
  conditions: string[];
  heightCm: number | null;
  emergencyContact: { name: string; relation: string; phone: string } | null; // phone in +8801XXXXXXXXX
};

/** fields the user changed in Edit profile / medical info (merged over the profile) */
export type ProfileEdits = Partial<{
  fullName: string;
  email: string;
  dob: string;
  gender: Gender;
  bloodGroup: string | null;
  medical: MedicalInfo;
  /** medicines the patient takes now (drives Home, reminders and the medicine check) */
  medications: Medication[];
  /** health overview readings (BP, sugar, weight, heart rate); weight lives only here */
  readings: Reading[];
}>;

/** the demo patient's record; a newly registered user starts with nothing */
const DEMO_MEDICAL: MedicalInfo = {
  allergies: ['Penicillin', 'Dust'],
  conditions: ['High blood pressure', 'Type 2 diabetes'],
  heightCm: 172,
  emergencyContact: { name: 'Nasrin Ahmed', relation: 'Wife', phone: '+8801811223344' },
};
const EMPTY_MEDICAL: MedicalInfo = { allergies: [], conditions: [], heightCm: null, emergencyContact: null };

/** the demo patient's sample data shows only for the demo account, never with the real API */
const showsDemoData = (s: AuthState) => USE_MOCK_API && !s.profile;

/** current user's medicines, outside React (used by the demo API) */
export function currentMedications(s: AuthState = state): Medication[] {
  return s.edits.medications ?? (showsDemoData(s) ? todaysMedications : []);
}

const DEMO_READINGS = demoReadings();

/** current user's health readings, outside React */
export function currentReadings(s: AuthState = state): Reading[] {
  return s.edits.readings ?? (showsDemoData(s) ? DEMO_READINGS : []);
}

/** current user's medical info, outside React (used by the demo API) */
export function currentMedicalInfo(s: AuthState = state): MedicalInfo {
  if (s.server) return medicalFromServer(s.server.patient);
  return s.edits.medical ?? (showsDemoData(s) ? DEMO_MEDICAL : EMPTY_MEDICAL);
}

function medicalFromServer(p: ServerPatient | null): MedicalInfo {
  if (!p) return EMPTY_MEDICAL;
  return {
    allergies: p.allergies.map((a) => a.allergen),
    conditions: p.conditions.map((c) => c.conditionName),
    heightCm: p.heightCm,
    emergencyContact:
      p.emergencyContactName && p.emergencyContactPhone
        ? { name: p.emergencyContactName, relation: p.emergencyContactRelation ?? '', phone: p.emergencyContactPhone }
        : null,
  };
}

/** demo patient's date of birth (matches patient.age) */
const DEMO_DOB = '12/03/1992';

type AuthState = {
  loggedIn: boolean;
  role: Role;
  phone: string | null;
  /** what the OTP screen is verifying for */
  mode: OtpMode;
  /** profile entered on the register screen (null otherwise) */
  profile: Registration | null;
  /** reset flow: true once the OTP was verified, so a new password may be set */
  resetVerified: boolean;
  /** signed in with a temporary password an admin gave: must choose their own before anything else */
  mustChangePassword: boolean;
  /** an admin signed this account up, so its owner has not accepted the terms yet */
  mustAcceptTerms: boolean;
  edits: ProfileEdits;
  /** real API: the saved sign-in is being restored at start-up (the splash screen stays) */
  restoring: boolean;
  /** real API: where the code was sent (an email or a phone number), as the server masked it */
  otpSentTo: string | null;
  /** real API: the signed-in account and, for a patient, the profile */
  server: { me: Me; patient: ServerPatient | null } | null;
};

const initial: AuthState = {
  loggedIn: false,
  role: 'patient',
  phone: null,
  mode: 'login',
  profile: null,
  resetVerified: false,
  mustChangePassword: false,
  mustAcceptTerms: false,
  edits: {},
  restoring: false,
  otpSentTo: null,
  server: null,
};
let state: AuthState = { ...initial, restoring: !USE_MOCK_API };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Demo "server": phone -> password. Never store real passwords like this; the API hashes them (Argon2). */
const passwords = new Map<string, string>([
  [DEMO_ACCOUNT.phone, DEMO_ACCOUNT.password],
  [DEMO_DOCTOR_ACCOUNT.phone, DEMO_DOCTOR_ACCOUNT.password],
  [DEMO_WALKIN_DOCTOR.phone, DEMO_WALKIN_DOCTOR.password],
]);
/** Demo "server": accounts still on an admin's temporary password. */
const temporary = new Set<string>([DEMO_WALKIN_DOCTOR.phone]);
/** Demo "server": accounts an admin made whose owner has not accepted the terms. */
const termsPending = new Set<string>([DEMO_WALKIN_DOCTOR.phone]);
/** Demo "server": phone -> role. One account has one role here, as in the app's sign-up. */
const roles = new Map<string, Role>([
  [DEMO_ACCOUNT.phone, 'patient'],
  [DEMO_DOCTOR_ACCOUNT.phone, 'doctor'],
  [DEMO_WALKIN_DOCTOR.phone, 'doctor'],
]);
let pendingPassword: string | null = null;
let pendingRole: Role = 'patient';

// ─────────────── real API helpers ───────────────

/** the identifier the code was sent to (the phone, or the email for an email-only sign-up) */
let otpIdentifier: string | null = null;
/** reset flow: the code is checked by the server together with the new password */
let resetCode: string | null = null;

const set = (patch: Partial<AuthState>) => {
  state = { ...state, ...patch };
  emit();
};

/** DD/MM/YYYY <-> YYYY-MM-DD */
const toIsoDate = (dmy: string) => {
  const [d, m, y] = dmy.split('/');
  return `${y}-${m}-${d}`;
};
const toDmy = (iso: string | null) => {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
const toGender = (sex: string | null): Gender | null => {
  const v = sex?.toLowerCase();
  return v === 'male' || v === 'female' || v === 'other' ? v : null;
};

/* ---- health readings on the server (/health-metrics) ---- */

type ApiMetric = { id: string; type: string; value: number; value2: number | null; context: string | null; measuredAt: string };
const SUGAR_FROM_API: Record<string, SugarContext> = { FASTING: 'fasting', AFTER_MEAL: 'afterMeal' };
const SUGAR_TO_API: Record<SugarContext, string> = { fasting: 'FASTING', afterMeal: 'AFTER_MEAL', random: 'RANDOM' };

function readingFromApi(m: ApiMetric): Reading | null {
  const base = { id: m.id, at: m.measuredAt };
  switch (m.type) {
    case 'BLOOD_PRESSURE':
      return m.value2 == null ? null : { ...base, kind: 'bp', systolic: m.value, diastolic: m.value2 };
    case 'BLOOD_GLUCOSE':
      return { ...base, kind: 'sugar', mmol: m.value, context: SUGAR_FROM_API[m.context ?? ''] ?? 'random' };
    case 'WEIGHT':
      return { ...base, kind: 'weight', kg: m.value };
    case 'PULSE':
      return { ...base, kind: 'heartRate', bpm: m.value };
    default:
      return null;
  }
}

function readingToApi(r: NewReading) {
  const common = { measuredAt: r.at };
  switch (r.kind) {
    case 'bp':
      return { ...common, type: 'BLOOD_PRESSURE', value: r.systolic, value2: r.diastolic, unit: 'mmHg' };
    case 'sugar':
      return { ...common, type: 'BLOOD_GLUCOSE', value: Math.round(r.mmol * 100) / 100, unit: 'mmol/L', context: SUGAR_TO_API[r.context] };
    case 'weight':
      return { ...common, type: 'WEIGHT', value: r.kg, unit: 'kg' };
    case 'heartRate':
      return { ...common, type: 'PULSE', value: r.bpm, unit: 'bpm' };
  }
}

/** Hermes has no crypto.randomUUID; the id only has to be unique, so a retry is not saved twice */
function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = (Math.random() * 16) | 0;
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });
}

/** the latest readings of the four kinds the app shows */
async function loadReadings() {
  const kinds = ['BLOOD_PRESSURE', 'BLOOD_GLUCOSE', 'WEIGHT', 'PULSE'];
  const pages = await Promise.all(
    kinds.map((t) => apiRequest<{ items: ApiMetric[] }>('GET', `/health-metrics?type=${t}&pageSize=100`)),
  );
  const readings = pages
    .flatMap((p) => p.items)
    .map(readingFromApi)
    .filter((r): r is Reading => r !== null);
  if (!state.server) return;
  state = { ...state, edits: { ...state.edits, readings } };
  emit();
}

/** after sign-in: who this is and, for a patient, their profile */
async function loadAccount(): Promise<string | null> {
  const me = await accountApi.me();
  const isDoctor = me.roles.includes('DOCTOR');
  if (!isDoctor && !me.roles.includes('PATIENT')) {
    await endSession();
    return 'This account is for the admin dashboard. Please sign in there.';
  }
  const patientProfile = !isDoctor && !me.mustChangePassword && !me.mustAcceptTerms ? await accountApi.patient() : null;
  // the app speaks the language saved on the server (set on another phone, or at sign-up)
  const serverLanguage = me.patientProfile?.preferredLanguage;
  if (serverLanguage) settingsStore.set({ language: serverLanguage === 'BN' ? 'bn' : 'en' });
  state = {
    ...state,
    loggedIn: true,
    restoring: false,
    role: isDoctor ? 'doctor' : 'patient',
    phone: me.phone,
    mustChangePassword: me.mustChangePassword,
    mustAcceptTerms: me.mustAcceptTerms,
    server: { me, patient: patientProfile },
  };
  emit();
  if (patientProfile) void loadReadings().catch(() => undefined);
  return null;
}

async function reloadPatient() {
  if (!state.server || state.role !== 'patient') return;
  const patientProfile = await accountApi.patient();
  set({ server: { ...state.server, patient: patientProfile } });
}

/** things to do while the session still works, right before signing out (e.g. stop push to this phone) */
const signOutTasks = new Set<() => Promise<unknown>>();
export function beforeSignOut(task: () => Promise<unknown>) {
  signOutTasks.add(task);
  return () => signOutTasks.delete(task);
}

/** forget the sign-in on this device */
async function endSession() {
  await clearTokens();
  otpIdentifier = null;
  resetCode = null;
  state = { ...initial };
  emit();
}

const friendly = (err: unknown, fallback?: string) => {
  if (err instanceof ApiError) {
    if (err.code === 'INVALID_CREDENTIALS') return 'Wrong number or password. Try again or reset it.';
    if (err.code === 'ACCOUNT_EXISTS') return 'An account with this number or email already exists. Log in instead.';
    if (err.code === 'ACCOUNT_DISABLED') return 'This account is disabled. Please contact support.';
    if (err.code === 'ACCOUNT_LOCKED') return 'Too many wrong tries. Please wait a few minutes and try again.';
  }
  return fallback && err instanceof ApiError && err.status === 400 ? fallback : errorMessage(err);
};

if (!USE_MOCK_API) {
  // an expired sign-in: refresh it; when that is no longer possible, back to the login screen
  setSessionHooks({
    refresh: refreshSession,
    onExpired: () => {
      if (state.loggedIn) void endSession();
    },
  });
  // stay signed in across restarts
  void (async () => {
    if (!(await storedRefreshToken())) return set({ restoring: false });
    const refreshed = await refreshSession();
    if (refreshed !== 'ok') return set({ restoring: false });
    try {
      await loadAccount();
    } catch {
      set({ restoring: false });
    }
  })();
}

export const authStore = {
  get: () => state,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** phone + password login. Resolves to an error message, or null on success. */
  loginWithPassword: async (phone: string, password: string): Promise<string | null> => {
    if (!USE_MOCK_API) {
      try {
        const res = await accountApi.login(phone, password);
        if (res.mfaRequired) return 'This account uses two-factor sign-in, which the app does not support yet.';
        await saveTokens(res);
        return await loadAccount();
      } catch (err) {
        if (err instanceof ApiError && err.code === 'ACCOUNT_NOT_VERIFIED') {
          // never finished sign-up: send a new code and let them verify now
          otpIdentifier = phone;
          await accountApi.resendOtp(phone).catch(() => undefined);
          set({ phone, mode: 'register', profile: null, otpSentTo: null });
          return 'VERIFY';
        }
        return friendly(err);
      }
    }
    const saved = passwords.get(phone);
    if (!saved) return 'No account found for this number. Create an account first.';
    if (saved !== password) return 'Wrong password. Try again or reset it.';
    state = { ...initial, loggedIn: true, phone, role: roles.get(phone) ?? 'patient', mustChangePassword: temporary.has(phone), mustAcceptTerms: termsPending.has(phone) };
    emit();
    return null;
  },
  /** first login on a temporary password: replace it. Resolves to an error message, or null on success. */
  changeTemporaryPassword: async (current: string, next: string): Promise<string | null> => {
    if (!state.phone && !state.server) return 'Nothing to change.';
    if (!state.mustChangePassword) return 'Nothing to change.';
    if (next === current) return 'Choose a password different from the temporary one.';
    const err = passwordError(next);
    if (err) return err;
    if (!USE_MOCK_API) {
      try {
        await accountApi.changePassword(current, next);
        return await loadAccount();
      } catch (e) {
        return friendly(e, 'The temporary password is not right.');
      }
    }
    if (!state.phone || passwords.get(state.phone) !== current) return 'The temporary password is not right.';
    passwords.set(state.phone, next);
    temporary.delete(state.phone);
    state = { ...state, mustChangePassword: false };
    emit();
    return null;
  },
  /** first login of an admin-made account, after the password: accept the terms (POST /auth/accept-terms) */
  acceptTerms: async (version: string): Promise<string | null> => {
    if (!state.mustAcceptTerms) return 'Nothing to accept.';
    if (state.mustChangePassword) return 'Choose your own password first.';
    if (!USE_MOCK_API) {
      try {
        await accountApi.acceptTerms(version);
        return await loadAccount();
      } catch (e) {
        return friendly(e, 'These terms have changed. Please read them again.');
      }
    }
    if (!state.phone) return 'Nothing to accept.';
    if (version !== TERMS_VERSION) return 'These terms have changed. Please read them again.';
    termsPending.delete(state.phone);
    state = { ...state, mustAcceptTerms: false };
    emit();
    return null;
  },
  /** register: create the account; it is activated by the code sent to the email (if given) or the number */
  requestRegistrationOtp: async (phone: string, profile: Registration, password: string, role: Role = 'patient'): Promise<string | null> => {
    if (!USE_MOCK_API) {
      try {
        const res = await accountApi.register({
          fullName: profile.fullName,
          phone,
          ...(profile.email ? { email: profile.email } : {}),
          password,
          role: role === 'doctor' ? 'DOCTOR' : 'PATIENT',
          acceptedTermsVersion: TERMS_VERSION,
        });
        // the server says where it sent the code: the number (SMS) when one is given
        otpIdentifier = res.identifier ?? phone;
        set({ phone, mode: 'register', profile, role, otpSentTo: res.verificationSentTo });
        return null;
      } catch (err) {
        return friendly(err);
      }
    }
    pendingPassword = password;
    pendingRole = role;
    state = { ...state, phone, mode: 'register', profile, role };
    emit();
    return null;
  },
  /** forgot password: resolves to an error message, or null when the OTP was sent */
  requestResetOtp: async (phone: string): Promise<string | null> => {
    if (!USE_MOCK_API) {
      try {
        // the server answers the same whether or not the account exists
        await accountApi.forgotPassword(phone);
        otpIdentifier = phone;
        set({ phone, mode: 'reset', profile: null, resetVerified: false, otpSentTo: null });
        return null;
      } catch (err) {
        return friendly(err);
      }
    }
    if (!passwords.has(phone)) return 'No account found for this number.';
    state = { ...state, phone, mode: 'reset', profile: null, resetVerified: false };
    emit();
    return null;
  },
  /** send the code again */
  resendOtp: async (): Promise<string | null> => {
    if (USE_MOCK_API || !otpIdentifier) return null;
    try {
      if (state.mode === 'reset') await accountApi.forgotPassword(otpIdentifier);
      else await accountApi.resendOtp(otpIdentifier);
      return null;
    } catch (err) {
      return friendly(err);
    }
  },
  /** resolves to an error message, or null when the code was accepted */
  verifyOtp: async (code: string): Promise<string | null> => {
    const wrong = 'That code is not correct. Please try again.';
    if (!USE_MOCK_API) {
      if (state.mode === 'reset') {
        // the server checks it with the new password (POST /auth/reset-password)
        resetCode = code;
        set({ resetVerified: true });
        return null;
      }
      if (!otpIdentifier) return 'Please start again.';
      try {
        const tokens = await accountApi.verifyOtp(otpIdentifier, code);
        await saveTokens(tokens);
        // date of birth and gender are not part of sign-up on the server: save them on the new profile
        const reg = state.profile;
        if (reg && state.role === 'patient') {
          await accountApi
            .updatePatient({ dateOfBirth: toIsoDate(reg.dob), sex: reg.gender })
            .catch(() => undefined); // they can add it later in Edit profile
        }
        otpIdentifier = null;
        return await loadAccount();
      } catch (err) {
        return friendly(err, 'That code is not correct or has expired. Please try again.');
      }
    }
    if (code !== DEMO_OTP) return wrong;
    if (state.mode === 'reset') {
      state = { ...state, resetVerified: true };
    } else {
      if (state.mode === 'register' && state.phone && pendingPassword) {
        passwords.set(state.phone, pendingPassword);
        roles.set(state.phone, pendingRole);
        pendingPassword = null;
      }
      state = { ...state, loggedIn: true };
    }
    emit();
    return null;
  },
  /** after a verified reset OTP; resolves to an error message, or null when the password was changed */
  setNewPassword: async (password: string): Promise<string | null> => {
    if (!USE_MOCK_API) {
      if (!otpIdentifier || !resetCode) return 'Please start again.';
      try {
        await accountApi.resetPassword(otpIdentifier, resetCode, password);
        otpIdentifier = null;
        resetCode = null;
        state = { ...initial };
        emit();
        return null;
      } catch (err) {
        return friendly(err, 'The code was not correct or has expired. Go back and request a new one.');
      }
    }
    if (!state.phone || !state.resetVerified) return 'Please start again.';
    passwords.set(state.phone, password);
    // a reset by OTP replaces a temporary password too
    temporary.delete(state.phone);
    state = { ...initial };
    emit();
    return null;
  },
  /**
   * Save profile changes. With the real API the profile fields go to PATCH /patients/me
   * (allergies and conditions one by one); medicines and readings have their own calls.
   * Resolves to an error message, or null when saved.
   */
  updateProfile: async (patch: ProfileEdits): Promise<string | null> => {
    if (USE_MOCK_API || !state.server) {
      state = { ...state, edits: { ...state.edits, ...patch } };
      emit();
      return null;
    }
    const { medications, readings } = patch;
    if (medications || readings) {
      set({ edits: { ...state.edits, ...(medications ? { medications } : {}), ...(readings ? { readings } : {}) } });
    }
    const current = state.server.patient;
    const body: PatientPatch = {};
    if (patch.fullName !== undefined) body.fullName = patch.fullName;
    if (patch.dob !== undefined) body.dateOfBirth = patch.dob ? toIsoDate(patch.dob) : null;
    if (patch.gender !== undefined) body.sex = patch.gender;
    if (patch.bloodGroup !== undefined) body.bloodGroup = patch.bloodGroup;
    const m = patch.medical;
    if (m) {
      body.heightCm = m.heightCm;
      body.emergencyContactName = m.emergencyContact?.name ?? null;
      body.emergencyContactPhone = m.emergencyContact?.phone ?? null;
      body.emergencyContactRelation = m.emergencyContact?.relation || null;
    }
    try {
      if (Object.keys(body).length) await accountApi.updatePatient(body);
      if (m && current) {
        const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
        for (const a of current.allergies) if (!m.allergies.some((x) => same(x, a.allergen))) await accountApi.removeAllergy(a.id);
        for (const x of m.allergies) if (!current.allergies.some((a) => same(x, a.allergen))) await accountApi.addAllergy(x.trim());
        for (const c of current.conditions) if (!m.conditions.some((x) => same(x, c.conditionName))) await accountApi.removeCondition(c.id);
        for (const x of m.conditions) if (!current.conditions.some((c) => same(x, c.conditionName))) await accountApi.addCondition(x.trim());
      }
      await reloadPatient();
      return null;
    } catch (err) {
      await reloadPatient().catch(() => undefined);
      return friendly(err);
    }
  },
  /** Save a reading. With the real API it is sent to /health-metrics; resolves to an error message, or null. */
  addReading: async (r: NewReading): Promise<string | null> => {
    const local = { ...r, id: newReadingId() } as Reading;
    const put = (readings: Reading[]) => {
      state = { ...state, edits: { ...state.edits, readings } };
      emit();
    };
    if (USE_MOCK_API || !state.server) {
      put([...currentReadings(), local]);
      return null;
    }
    try {
      const saved = await apiRequest<ApiMetric>('POST', '/health-metrics', { ...readingToApi(r), clientRef: uuid() });
      put([...currentReadings(), readingFromApi(saved) ?? local]);
      return null;
    } catch (err) {
      return friendly(err);
    }
  },
  removeReading: async (id: string): Promise<string | null> => {
    if (!USE_MOCK_API && state.server) {
      try {
        await apiRequest<void>('DELETE', `/health-metrics/${encodeURIComponent(id)}`);
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 404)) return friendly(err);
      }
    }
    state = { ...state, edits: { ...state.edits, readings: currentReadings().filter((r) => r.id !== id) } };
    emit();
    return null;
  },
  /** fetch readings again (pull to refresh) */
  reloadReadings: async (): Promise<string | null> => {
    if (USE_MOCK_API || !state.server?.patient) return null;
    try {
      await loadReadings();
      return null;
    } catch (err) {
      return friendly(err);
    }
  },
  setMedications: (medications: Medication[]) => {
    state = { ...state, edits: { ...state.edits, medications } };
    emit();
  },
  logout: () => {
    if (!USE_MOCK_API) {
      void Promise.allSettled([...signOutTasks].map((t) => t()))
        .then(() => accountApi.logout())
        .catch(() => undefined)
        .finally(() => void endSession());
      return;
    }
    state = initial;
    emit();
  },
};

/** Password rules shared by register and reset (as the server checks): 8+ chars, upper and lower case letters and a number. */
export function passwordError(pw: string): string | null {
  if (pw.length < 8) return 'Use at least 8 characters';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) return 'Use both capital and small letters';
  if (!/\d/.test(pw)) return 'Add a number';
  return null;
}

/** 0–4 score for the strength meter */
export function passwordStrength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  else if (/\d/.test(pw) && /[A-Za-z]/.test(pw)) s = Math.max(s, 1);
  return Math.min(s, 4);
}

export function useAuth() {
  return useSyncExternalStore(authStore.subscribe, authStore.get, authStore.get);
}

/** Name/phone to show in the app: the signed-in account (real API), the registered profile, else the demo patient. */
export function useCurrentUser() {
  const auth = useAuth();
  const { profile, phone, edits, server } = auth;
  const sp = server?.patient ?? null;
  const fullName = server ? (sp?.user.fullName ?? server.me.fullName) : (edits.fullName ?? profile?.fullName ?? patient.fullName);
  const dob = server ? toDmy(sp?.dateOfBirth ?? null) : (edits.dob ?? profile?.dob ?? DEMO_DOB);
  const parts = fullName.trim().split(/\s+/);
  return {
    fullName,
    firstName: parts[0],
    initials: (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase(),
    phone: phone ? formatBdPhone(phone) : server ? '' : patient.phone,
    /** DD/MM/YYYY; empty when the user has not added it */
    dob: dob ?? '',
    age: dob ? ageFromDob(dob) : null,
    gender: server ? (toGender(sp?.sex ?? null) ?? ('other' as Gender)) : (edits.gender ?? profile?.gender ?? ('male' as Gender)),
    email: server ? (server.me.email ?? '') : (edits.email ?? profile?.email ?? ''),
    /** not collected at sign-up; the user adds it in Edit profile or medical info */
    bloodGroup: server ? (sp?.bloodGroup ?? null) : edits.bloodGroup !== undefined ? edits.bloodGroup : profile ? null : patient.bloodGroup,
    medical: currentMedicalInfo(auth),
    medications: currentMedications(auth),
    readings: currentReadings(auth),
    /** latest weight reading (the single source for weight) */
    weightKg: readingsOf(currentReadings(auth), 'weight')[0]?.kg ?? null,
    isNew: !!profile || !!server,
  };
}

function ageFromDob(dob: string) {
  const [d, m, y] = dob.split('/').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}

/** Bangladesh mobile: 01[3-9] + 8 digits. Accepts with/without leading 0. Returns +8801XXXXXXXXX or null. */
export function normalizeBdPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '').replace(/^880/, '');
  const local = digits.startsWith('0') ? digits : `0${digits}`;
  return /^01[3-9]\d{8}$/.test(local) ? `+88${local}` : null;
}

/** Validates DD/MM/YYYY: a real calendar date, not in the future, age under 120. Returns an error or null. */
export function dobError(input: string): string | null {
  const m = input.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return 'Use the format DD/MM/YYYY';
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return 'This date does not exist';
  const now = new Date();
  if (date > now) return 'Date of birth cannot be in the future';
  if (now.getFullYear() - y > 120) return 'Please check the year';
  return null;
}

/** Inserts slashes while typing: 12031992 -> 12/03/1992 */
export function maskDob(input: string) {
  const d = input.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

export function formatBdPhone(e164: string) {
  // +8801712345678 -> +880 1712-345678
  const m = e164.match(/^\+880(\d{4})(\d{6})$/);
  return m ? `+880 ${m[1]}-${m[2]}` : e164;
}
