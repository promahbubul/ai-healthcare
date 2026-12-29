/**
 * Demo doctor-side "server", used while EXPO_PUBLIC_API_URL is not set.
 * Same shapes as the backend (./practice-types) and the same rules:
 * the appointment state machine (appointment.rules.ts), the patient-chart
 * care window (24 h before, during, 7 days after), prescriptions as
 * draft → issued, and visit summaries as AI draft → doctor publishes.
 *
 * ⚠️ DEMO DATA ONLY. Patients, notes and medicines below are made up.
 */
import { authStore, DEMO_WALKIN_DOCTOR } from '@/lib/auth-store';

import { ApiError } from './client';
import { parseMeetLink } from '@/lib/meet-link';
import type {
  ApplyRequest,
  ApptAction,
  ApptStatus,
  Availability,
  CompleteRequest,
  CreateTimeOffRequest,
  CredentialDocument,
  CredentialDocumentStatus,
  CredentialMime,
  DocumentKind,
  DoctorAppointment,
  DoctorIntake,
  MyDoctorProfile,
  MyPatient,
  PatientChart,
  Prescription,
  PrescriptionBody,
  SetAvailabilityRequest,
  SpecialtyRef,
  StartCredentialUploadResponse,
  TimeOff,
  UpdateDoctorRequest,
  UpdateSummaryRequest,
  UploadedDocument,
  VisitSummary,
  VideoState,
} from './practice-types';
import type { Paginated } from './types';

const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms));
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();
const clone = <T>(v: T): T => structuredClone(v);
const newId = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const notFound = (what: string) => new ApiError(404, 'NOT_FOUND', `${what} not found`);
const conflict = (code: string, message: string) => new ApiError(409, code, message);
const page = <T>(items: T[]): Paginated<T> => ({ items, meta: { page: 1, pageSize: 50, total: items.length, totalPages: 1 } });

// same limits as the backend scheduling policy
const CHECK_IN_OPENS_MINUTES = 30;
const START_EARLY_MINUTES = 15;
const NO_SHOW_AFTER_MINUTES = 15;
const CARE_BEFORE = DAY;
const CARE_AFTER = 7 * DAY;

export const SPECIALTIES: SpecialtyRef[] = [
  { id: 'sp_gen', name: 'General medicine', nameBn: 'মেডিসিন' },
  { id: 'sp_card', name: 'Cardiology', nameBn: 'হৃদরোগ' },
  { id: 'sp_ped', name: 'Pediatrics', nameBn: 'শিশুরোগ' },
  { id: 'sp_gyn', name: 'Gynecology', nameBn: 'স্ত্রীরোগ' },
  { id: 'sp_derm', name: 'Dermatology', nameBn: 'চর্মরোগ' },
  { id: 'sp_ent', name: 'ENT', nameBn: 'নাক-কান-গলা' },
];

// ───────────────────────────── Doctor profiles ─────────────────────────────

const DEMO_DOCTOR_ID = 'doc_demo';

function demoProfile(): MyDoctorProfile {
  return {
    id: DEMO_DOCTOR_ID,
    fullName: 'Dr. Farhana Akter',
    bio: 'MBBS, FCPS (Medicine). 9 years treating fever, diabetes and blood pressure.',
    experienceYears: 9,
    consultationFee: '800',
    currency: 'BDT',
    languages: ['bn', 'en'],
    verified: true,
    specialties: [SPECIALTIES[0]],
    clinics: [{ id: 'cl_1', name: 'Popular Diagnostic, Dhanmondi', city: 'Dhaka', role: 'Consultant' }],
    registrationNumber: 'A-54321',
    verificationStatus: 'APPROVED',
    autoConfirmBookings: false,
    latestVerification: {
      status: 'APPROVED',
      reviewNotes: null,
      reviewedAt: iso(Date.now() - 40 * DAY),
      createdAt: iso(Date.now() - 42 * DAY),
      documentStatus: 'AVAILABLE',
      documentMimeType: 'image/jpeg',
      documentUploadedAt: iso(Date.now() - 42 * DAY),
    },
  };
}

/** one profile per signed-in phone; a newly registered doctor starts unverified */
const profiles = new Map<string, MyDoctorProfile>();

function key() {
  return authStore.get().phone ?? 'demo';
}

/** A doctor an admin added in person: application pending, specialist, the degree still to upload. */
function walkInProfile(): MyDoctorProfile {
  return {
    ...demoProfile(),
    id: newId('doc'),
    fullName: 'Dr. Nasrin Sultana',
    bio: null,
    experienceYears: 12,
    consultationFee: '1000',
    languages: ['bn'],
    verified: false,
    specialties: [SPECIALTIES[1]],
    clinics: [],
    registrationNumber: 'A-77001',
    verificationStatus: 'PENDING',
    latestVerification: {
      status: 'PENDING',
      reviewNotes: null,
      reviewedAt: null,
      createdAt: iso(Date.now() - DAY),
      documentStatus: 'AVAILABLE',
      documentMimeType: 'image/jpeg',
      documentUploadedAt: iso(Date.now() - DAY),
      isSpecialist: true,
      specialistDegree: 'MD (Cardiology)',
    },
  };
}

function me(): MyDoctorProfile {
  const k = key();
  let p = profiles.get(k);
  if (!p && k === DEMO_WALKIN_DOCTOR.phone) {
    p = walkInProfile();
    // the admin uploaded both sides of the NID with the certificate
    papersOf(k).set('NID_FRONT', { status: 'AVAILABLE', mimeType: 'image/jpeg', uploadedAt: iso(Date.now() - DAY) });
    papersOf(k).set('NID_BACK', { status: 'AVAILABLE', mimeType: 'image/jpeg', uploadedAt: iso(Date.now() - DAY) });
    profiles.set(k, p);
  }
  if (!p) {
    const reg = authStore.get().profile;
    p = reg
      ? {
          ...demoProfile(),
          id: newId('doc'),
          fullName: reg.fullName.startsWith('Dr') ? reg.fullName : `Dr. ${reg.fullName}`,
          bio: null,
          experienceYears: null,
          consultationFee: null,
          languages: [],
          verified: false,
          specialties: [],
          clinics: [],
          registrationNumber: null,
          verificationStatus: 'NOT_SUBMITTED',
          latestVerification: null,
        }
      : demoProfile();
    profiles.set(k, p);
  }
  return p;
}

function requireVerified() {
  if (me().verificationStatus !== 'APPROVED') throw new ApiError(403, 'DOCTOR_NOT_VERIFIED', 'Only verified doctors can do this');
}

const PAPER_LABEL: Record<DocumentKind, string> = {
  BMDC_CERTIFICATE: 'BMDC registration certificate',
  NID_FRONT: 'National ID card (front)',
  NID_BACK: 'National ID card (back)',
  SPECIALIST_DEGREE: 'Specialist degree certificate',
};

type Paper = { status: CredentialDocumentStatus; mimeType: string; uploadedAt: string | null };
/** NID and degree papers for each phone's application (the BMDC certificate lives on latestVerification) */
const papers = new Map<string, Map<DocumentKind, Paper>>();
function papersOf(k = key()) {
  let m = papers.get(k);
  if (!m) papers.set(k, (m = new Map()));
  return m;
}

/** like the API: every paper the application asks for, and which are missing */
function withDocuments(p: MyDoctorProfile): MyDoctorProfile {
  const v = p.latestVerification;
  if (!v) return p;
  const own = papersOf();
  const kinds: DocumentKind[] = ['BMDC_CERTIFICATE', 'NID_FRONT', 'NID_BACK', ...(v.isSpecialist ? (['SPECIALIST_DEGREE'] as const) : [])];
  const documents = kinds.map((kind) => {
    const d =
      kind === 'BMDC_CERTIFICATE'
        ? { status: v.documentStatus ?? null, mimeType: v.documentMimeType ?? null, uploadedAt: v.documentUploadedAt ?? null }
        : (own.get(kind) ?? { status: null, mimeType: null, uploadedAt: null });
    return { kind, label: PAPER_LABEL[kind], required: true, ...d };
  });
  return {
    ...p,
    latestVerification: { ...v, documents, missingDocuments: documents.filter((d) => d.status !== 'AVAILABLE').map((d) => d.kind) },
  };
}

export async function getMyProfile(): Promise<MyDoctorProfile> {
  await wait(300);
  return clone(withDocuments(me()));
}

export async function updateMyProfile(body: UpdateDoctorRequest): Promise<MyDoctorProfile> {
  await wait();
  const p = me();
  if (body.bio !== undefined) p.bio = body.bio;
  if (body.experienceYears !== undefined) p.experienceYears = body.experienceYears;
  if (body.consultationFee !== undefined) p.consultationFee = String(body.consultationFee);
  if (body.languages !== undefined) p.languages = body.languages;
  if (body.autoConfirmBookings !== undefined) p.autoConfirmBookings = body.autoConfirmBookings;
  if (body.specialtyIds) p.specialties = SPECIALTIES.filter((s) => body.specialtyIds!.includes(s.id));
  return clone(p);
}

export async function apply(body: ApplyRequest): Promise<MyDoctorProfile> {
  await wait(900);
  const p = me();
  if (p.verificationStatus === 'PENDING') throw conflict('APPLICATION_PENDING', 'Your application is already under review');
  if (p.verificationStatus === 'APPROVED') throw conflict('ALREADY_VERIFIED', 'Your account is already verified');
  if (body.isSpecialist && !body.specialistDegree?.trim()) throw new ApiError(400, 'VALIDATION_ERROR', 'Name your specialist degree');
  const specialties = SPECIALTIES.filter((s) => body.specialtyIds.includes(s.id));
  if (specialties.length !== new Set(body.specialtyIds).size) throw new ApiError(400, 'VALIDATION_ERROR', 'One or more specialties do not exist');
  Object.assign(p, {
    registrationNumber: body.registrationNumber,
    bio: body.bio,
    experienceYears: body.experienceYears,
    consultationFee: String(body.consultationFee),
    languages: body.languages,
    specialties,
    verificationStatus: 'PENDING',
    latestVerification: {
      status: 'PENDING',
      reviewNotes: null,
      reviewedAt: null,
      createdAt: iso(Date.now()),
      isSpecialist: !!body.isSpecialist,
      specialistDegree: body.isSpecialist ? (body.specialistDegree ?? null) : null,
    },
  } satisfies Partial<MyDoctorProfile>);
  // a new application starts with no papers
  papersOf().clear();
  return clone(withDocuments(p));
}

// Certificate upload: start → file to storage → complete (backend credential.service).

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** the file the demo "storage" received for each phone, by size */
const stored = new Map<string, number>();

function pendingVerification() {
  const p = me();
  if (p.verificationStatus !== 'PENDING' || !p.latestVerification) {
    throw conflict('NO_PENDING_APPLICATION', 'There is no application under review');
  }
  return p.latestVerification;
}

export const startCredentialUpload = (body: { mimeType: CredentialMime; sizeBytes: number }) => startDocumentUpload('BMDC_CERTIFICATE', body);

export async function startDocumentUpload(kind: DocumentKind, body: { mimeType: CredentialMime; sizeBytes: number }): Promise<StartCredentialUploadResponse> {
  await wait(300);
  const v = pendingVerification();
  if (kind === 'SPECIALIST_DEGREE' && !v.isSpecialist) throw conflict('NOT_A_SPECIALIST', 'The application does not claim a specialist degree');
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(body.mimeType)) throw new ApiError(400, 'VALIDATION_ERROR', 'Use a PDF, JPG or PNG file');
  if (body.sizeBytes > MAX_UPLOAD_BYTES) throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Files must be 10 MB or smaller');
  stored.delete(`${key()}:${kind}`);
  if (kind === 'BMDC_CERTIFICATE') Object.assign(v, { documentStatus: 'PENDING_UPLOAD', documentMimeType: body.mimeType, documentUploadedAt: null });
  else papersOf().set(kind, { status: 'PENDING_UPLOAD', mimeType: body.mimeType, uploadedAt: null });
  return {
    verificationId: 'ver_demo',
    upload: { method: 'POST', url: `mock://storage/${kind}`, fields: {}, fileField: 'file', maxBytes: MAX_UPLOAD_BYTES, expiresAt: iso(Date.now() + HOUR) },
  };
}

/** Demo stand-in for the storage upload (the real app posts the file to upload.url). */
export async function receiveFile(sizeBytes: number, kind: DocumentKind = 'BMDC_CERTIFICATE') {
  await wait(800);
  if (sizeBytes > MAX_UPLOAD_BYTES) throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'File is too large');
  stored.set(`${key()}:${kind}`, sizeBytes);
}

export async function completeCredentialUpload(): Promise<CredentialDocument> {
  const d = await completeDocumentUpload('BMDC_CERTIFICATE');
  return { verificationId: d.verificationId, documentStatus: d.status, mimeType: d.mimeType, uploadedAt: d.uploadedAt };
}

export async function completeDocumentUpload(kind: DocumentKind): Promise<UploadedDocument> {
  await wait(500);
  const v = pendingVerification();
  const current: Paper | undefined =
    kind === 'BMDC_CERTIFICATE'
      ? v.documentStatus
        ? { status: v.documentStatus, mimeType: v.documentMimeType ?? '', uploadedAt: v.documentUploadedAt ?? null }
        : undefined
      : papersOf().get(kind);
  const view = (d: Paper): UploadedDocument => ({ verificationId: 'ver_demo', kind, status: d.status, mimeType: d.mimeType, uploadedAt: d.uploadedAt });
  if (current?.status === 'AVAILABLE') return view(current);
  if (current?.status !== 'PENDING_UPLOAD') throw conflict('UPLOAD_NOT_STARTED', 'Start the upload first');
  if (!stored.has(`${key()}:${kind}`)) throw conflict('UPLOAD_NOT_FOUND', 'The file has not been uploaded yet');
  const done: Paper = { ...current, status: 'AVAILABLE', uploadedAt: iso(Date.now()) };
  if (kind === 'BMDC_CERTIFICATE') Object.assign(v, { documentStatus: 'AVAILABLE', documentUploadedAt: done.uploadedAt });
  else papersOf().set(kind, done);
  return view(done);
}

/** Demo only: what an admin's decision looks like on the doctor's side. Not a backend endpoint. */
export function demoApprove() {
  const p = me();
  if (p.verificationStatus !== 'PENDING') return;
  // an admin cannot approve before the papers are in
  if (withDocuments(p).latestVerification?.missingDocuments?.length) return;
  p.verificationStatus = 'APPROVED';
  p.verified = true;
  p.latestVerification = { ...p.latestVerification!, status: 'APPROVED', reviewedAt: iso(Date.now()) };
}

// ───────────────────────────── Schedule ─────────────────────────────

type DemoRule = { weekday: number; startTime: string; endTime: string; type: 'IN_PERSON' | 'ONLINE'; maxPatients: number };

// weekday 0 = Sunday. Clinic evenings Sat/Mon/Wed, online afternoons Sun/Tue/Thu, Friday off.
const DEFAULT_WEEK: DemoRule[] = [
  ...[6, 1, 3].map((weekday) => ({ weekday, startTime: '17:00', endTime: '21:00', type: 'IN_PERSON' as const, maxPatients: 30 })),
  ...[0, 2, 4].map((weekday) => ({ weekday, startTime: '13:00', endTime: '15:00', type: 'ONLINE' as const, maxPatients: 25 })),
];

/**
 * Today's demo sessions: a morning clinic (one patient seen, one still waiting), the online
 * session 4–7 PM with a serial queue of nine (serial 1 is being seen), and an evening clinic.
 */
const DEMO_NOW = Date.now();
const DHAKA_OFFSET = 6 * HOUR;
const todayKey = new Date(DEMO_NOW + DHAKA_OFFSET).toISOString().slice(0, 10);
const todayWeekday = new Date(DEMO_NOW + DHAKA_OFFSET).getUTCDay();
const todayStartMs = Date.parse(`${todayKey}T00:00:00+06:00`);
const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

type DemoSession = { startMs: number; endMs: number };
const todayRules: DemoRule[] = [
  { weekday: todayWeekday, startTime: '10:00', endTime: '13:00', type: 'IN_PERSON', maxPatients: 25 },
  { weekday: todayWeekday, startTime: '16:00', endTime: '19:00', type: 'ONLINE', maxPatients: 25 },
  { weekday: todayWeekday, startTime: '20:00', endTime: '23:00', type: 'IN_PERSON', maxPatients: 30 },
];
const onlineStart = toMinutes('16:00');

const sessionOf = (r: DemoRule, dayStartMs: number): DemoSession => ({
  startMs: dayStartMs + toMinutes(r.startTime) * MIN,
  endMs: dayStartMs + toMinutes(r.endTime) * MIN,
});
const todaySession = (type: DemoRule['type'], before: boolean) => {
  const r = todayRules.find((x) => x.type === type && (type === 'ONLINE' || (toMinutes(x.startTime) < onlineStart) === before));
  return r ? sessionOf(r, todayStartMs) : null;
};
/** the next session of this type in the usual week, from tomorrow on */
const nextWeekSession = (type: DemoRule['type']): DemoSession => {
  for (let d = 1; d <= 7; d++) {
    const r = DEFAULT_WEEK.find((x) => x.type === type && x.weekday === (todayWeekday + d) % 7);
    if (r) return sessionOf(r, todayStartMs + d * DAY);
  }
  throw new Error('demo week has no session');
};

let availability: Availability = {
  timezone: 'Asia/Dhaka',
  rules: [...DEFAULT_WEEK.filter((r) => r.weekday !== todayWeekday), ...todayRules].map((r, i) => ({ id: `av_${i}`, slotMinutes: 15, ...r })),
};
let timeOff: TimeOff[] = [];

export async function getAvailability(): Promise<Availability> {
  await wait(300);
  return clone(availability);
}

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export async function setAvailability(body: SetAvailabilityRequest): Promise<Availability> {
  await wait();
  body.rules.forEach((r, i) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.endTime)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Time must be HH:mm (24-hour)');
    }
    if (toMin(r.endTime) <= toMin(r.startTime)) throw new ApiError(400, 'VALIDATION_ERROR', 'End time must be after start time');
    // like the API: a clinic session for 30 unless told otherwise
    const max = r.maxPatients ?? 30;
    if (!Number.isInteger(max) || max < 1 || max > 100) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Patients per session must be from 1 to 100');
    }
    if (r.type !== undefined && r.type !== 'IN_PERSON' && r.type !== 'ONLINE') throw new ApiError(400, 'VALIDATION_ERROR', 'Choose clinic or online');
    body.rules.slice(i + 1).forEach((o) => {
      if (o.weekday === r.weekday && toMin(r.startTime) < toMin(o.endTime) && toMin(o.startTime) < toMin(r.endTime)) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Two time windows overlap on the same day');
      }
    });
  });
  availability = {
    timezone: body.timezone,
    rules: body.rules.map((r) => ({ ...r, type: r.type ?? 'IN_PERSON', maxPatients: r.maxPatients ?? 30, id: newId('av') })),
  };
  return clone(availability);
}

export async function listTimeOff(): Promise<TimeOff[]> {
  await wait(250);
  return clone(timeOff.filter((t) => new Date(t.endsAt).getTime() > Date.now()));
}

export async function addTimeOff(body: CreateTimeOffRequest): Promise<TimeOff> {
  await wait();
  const s = new Date(body.startsAt).getTime();
  const e = new Date(body.endsAt).getTime();
  if (e <= s) throw new ApiError(400, 'VALIDATION_ERROR', 'End must be after start');
  const clashing = appointments.filter(
    (a) => ['REQUESTED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'].includes(a.status) && new Date(a.startsAt).getTime() < e && new Date(a.endsAt).getTime() > s,
  ).length;
  if (clashing) {
    throw conflict('APPOINTMENTS_IN_RANGE', `You have ${clashing} active appointment(s) in this period. Cancel or reschedule them first`);
  }
  const t: TimeOff = { id: newId('to'), startsAt: body.startsAt, endsAt: body.endsAt, reason: body.reason ?? null, createdAt: iso(Date.now()) };
  timeOff.push(t);
  return clone(t);
}

export async function removeTimeOff(id: string): Promise<void> {
  await wait(250);
  timeOff = timeOff.filter((t) => t.id !== id);
}

// ───────────────────────────── Patients & appointments ─────────────────────────────

type DemoPatient = {
  id: string;
  fullName: string;
  age: number;
  sex: string;
  bloodGroup: string | null;
  chart: Pick<PatientChart, 'allergies' | 'conditions' | 'medications' | 'latestMetrics'>;
};

const now0 = Date.now();
const rec = (daysAgo: number) => iso(now0 - daysAgo * DAY);

const patients: DemoPatient[] = [
  {
    id: 'pt_1',
    fullName: 'Rahima Begum',
    age: 45,
    sex: 'female',
    bloodGroup: 'B+',
    chart: {
      allergies: [{ id: 'al_1', allergen: 'Penicillin', reaction: 'Rash and itching', severity: 'MODERATE', source: 'PATIENT_REPORTED', recordedAt: rec(300) }],
      conditions: [{ id: 'cd_1', conditionName: 'Type 2 diabetes', status: 'ACTIVE', source: 'CLINICIAN_ENTERED', recordedAt: rec(10) }],
      medications: [{ id: 'md_1', medicationName: 'Metformin', strength: '500 mg', instructions: '1 tablet after breakfast and dinner', startDate: rec(10), source: 'CLINICIAN_ENTERED' }],
      latestMetrics: [
        { type: 'BLOOD_GLUCOSE', latest: { value: 8.4, value2: null, unit: 'mmol/L', measuredAt: rec(1) } },
        { type: 'BLOOD_PRESSURE', latest: { value: 128, value2: 82, unit: 'mmHg', measuredAt: rec(2) } },
      ],
    },
  },
  {
    id: 'pt_2',
    fullName: 'Karim Uddin',
    age: 62,
    sex: 'male',
    bloodGroup: 'O+',
    chart: {
      allergies: [],
      conditions: [{ id: 'cd_2', conditionName: 'High blood pressure', status: 'ACTIVE', source: 'CLINICIAN_ENTERED', recordedAt: rec(2) }],
      medications: [{ id: 'md_2', medicationName: 'Amlodipine', strength: '5 mg', instructions: '1 tablet every morning', startDate: rec(2), source: 'CLINICIAN_ENTERED' }],
      latestMetrics: [{ type: 'BLOOD_PRESSURE', latest: { value: 152, value2: 94, unit: 'mmHg', measuredAt: rec(0) } }],
    },
  },
  {
    id: 'pt_3',
    fullName: 'Nusrat Jahan',
    age: 28,
    sex: 'female',
    bloodGroup: null,
    chart: { allergies: [], conditions: [], medications: [], latestMetrics: [] },
  },
  {
    id: 'pt_4',
    fullName: 'Abdul Malek',
    age: 55,
    sex: 'male',
    bloodGroup: 'A+',
    chart: {
      allergies: [{ id: 'al_4', allergen: 'Sulfa drugs', reaction: null, severity: 'UNKNOWN', source: 'PATIENT_REPORTED', recordedAt: rec(90) }],
      conditions: [{ id: 'cd_4', conditionName: 'Asthma', status: 'ACTIVE', source: 'PATIENT_REPORTED', recordedAt: rec(90) }],
      medications: [{ id: 'md_4', medicationName: 'Salbutamol inhaler', strength: '100 mcg', instructions: '2 puffs when breathless', startDate: null, source: 'PATIENT_REPORTED' }],
      latestMetrics: [],
    },
  },
  // six more who booked today's online session
  ...(
    [
      ['pt_5', 'Fatema Akter', 34, 'female', 'A+'],
      ['pt_6', 'Mizanur Rahman', 48, 'male', 'B+'],
      ['pt_7', 'Sharmin Sultana', 26, 'female', 'O+'],
      ['pt_8', 'Habibur Rahman', 67, 'male', 'AB+'],
      ['pt_9', 'Ayesha Siddika', 39, 'female', null],
      ['pt_10', 'Tanvir Hasan', 31, 'male', 'O-'],
    ] as const
  ).map(([id, fullName, age, sex, bloodGroup]) => ({
    id,
    fullName,
    age,
    sex,
    bloodGroup,
    chart: { allergies: [], conditions: [], medications: [], latestMetrics: [] },
  })),
];

const patientById = (id: string) => patients.find((p) => p.id === id);

type Appt = Omit<DoctorAppointment, 'allowedActions' | 'doctor' | 'patient' | 'clinic' | 'consultation'> & {
  patientId: string;
  consultation: Omit<NonNullable<DoctorAppointment['consultation']>, 'prescriptions'> | null;
};

function appt(patientId: string, startMs: number, status: ApptStatus, type: Appt['type'], reason: string, extra: Partial<Appt> = {}): Appt {
  const started = status === 'IN_PROGRESS' || status === 'COMPLETED';
  return {
    id: newId('ap'),
    patientId,
    status,
    type,
    startsAt: iso(startMs),
    endsAt: iso(startMs + 15 * MIN),
    timezone: 'Asia/Dhaka',
    reason,
    fee: { amount: type === 'ONLINE' ? '800' : '700', currency: 'BDT' },
    cancellationReason: null,
    cancelledAt: null,
    confirmedAt: status === 'REQUESTED' ? null : iso(startMs - DAY),
    checkedInAt: ['CHECKED_IN', 'IN_PROGRESS', 'COMPLETED'].includes(status) ? iso(startMs - 5 * MIN) : null,
    completedAt: status === 'COMPLETED' ? iso(startMs + 15 * MIN) : null,
    rescheduleCount: 0,
    createdAt: iso(startMs - 3 * DAY),
    consultation: started
      ? {
          id: newId('cs'),
          status: status === 'COMPLETED' ? 'COMPLETED' : 'IN_PROGRESS',
          startedAt: iso(startMs),
          endedAt: status === 'COMPLETED' ? iso(startMs + 15 * MIN) : null,
          followUpPlans: [],
          notes: [],
        }
      : null,
    ...extra,
  };
}

/**
 * A booking for a session, as the API makes it: it spans the whole session and its serial is
 * its place in booking order, so each call books the next serial.
 */
let bookingSeq = 0;
function serialBooking(patientId: string, s: DemoSession, status: ApptStatus, type: Appt['type'], reason: string, extra: Partial<Appt> = {}): Appt {
  bookingSeq += 1;
  return appt(patientId, s.startMs, status, type, reason, {
    endsAt: iso(s.endMs),
    createdAt: iso(s.startMs - 3 * DAY + bookingSeq * MIN),
    confirmedAt: iso(s.startMs - 3 * DAY + bookingSeq * MIN),
    ...extra,
  });
}

const clinicEarlier = todaySession('IN_PERSON', true)!;
const onlineNow = todaySession('ONLINE', false)!;
const clinicLater = todaySession('IN_PERSON', false)!;
const laterOnline = nextWeekSession('ONLINE');

const pastSugar = appt('pt_1', now0 - 10 * DAY, 'COMPLETED', 'IN_PERSON', 'High sugar on home test');
const pastBp = appt('pt_2', now0 - 2 * DAY, 'COMPLETED', 'IN_PERSON', 'Headache and high BP');

const appointments: Appt[] = [
  // this morning's clinic: one seen, one still waiting
  serialBooking('pt_3', clinicEarlier, 'COMPLETED', 'IN_PERSON', 'Itchy rash on both arms'),
  serialBooking('pt_2', clinicEarlier, 'CHECKED_IN', 'IN_PERSON', 'Blood pressure follow-up', { checkedInAt: iso(now0 - 40 * MIN) }),
  // the online session 4–7 PM: serial 1 is being seen, 2–9 wait for the link
  serialBooking('pt_1', onlineNow, 'IN_PROGRESS', 'ONLINE', 'Fever and cough for 3 days'),
  serialBooking('pt_4', onlineNow, 'CONFIRMED', 'ONLINE', 'Cough not getting better'),
  serialBooking('pt_2', onlineNow, 'CONFIRMED', 'ONLINE', 'Question about BP medicine'),
  serialBooking('pt_5', onlineNow, 'CONFIRMED', 'ONLINE', 'Burning when passing urine'),
  serialBooking('pt_6', onlineNow, 'CONFIRMED', 'ONLINE', 'Chest tightness after climbing stairs'),
  serialBooking('pt_7', onlineNow, 'CONFIRMED', 'ONLINE', 'Migraine twice a week'),
  serialBooking('pt_8', onlineNow, 'CONFIRMED', 'ONLINE', 'Knee pain, hard to walk'),
  serialBooking('pt_9', onlineNow, 'CONFIRMED', 'ONLINE', 'Feeling tired, hair falling'),
  serialBooking('pt_10', onlineNow, 'CONFIRMED', 'ONLINE', 'Acid reflux after meals'),
  // this evening's clinic
  serialBooking('pt_4', clinicLater, 'CONFIRMED', 'IN_PERSON', 'Breathlessness at night'),
  // the next online day
  serialBooking('pt_3', laterOnline, 'CONFIRMED', 'ONLINE', 'Follow-up for rash'),
  serialBooking('pt_2', laterOnline, 'CANCELLED', 'ONLINE', 'Routine check', { cancellationReason: 'Patient travelling', cancelledAt: rec(1) }),
  pastSugar,
  pastBp,
  appt('pt_4', now0 - 30 * DAY, 'COMPLETED', 'ONLINE', 'Cough with wheeze'),
];

// the consultation in progress began 20 minutes ago
for (const a of appointments) {
  if (a.status === 'IN_PROGRESS' && a.consultation) a.consultation.startedAt = iso(now0 - 20 * MIN);
}

// a little history so the past visits look real
pastSugar.consultation!.notes.push({
  id: 'nt_1',
  note: 'Fasting sugar 9.8 at home for a week. No symptoms of low sugar. Start metformin 500 mg twice daily. Diet advice given. Review in 3 months, HbA1c before.',
  authorId: DEMO_DOCTOR_ID,
  createdAt: rec(10),
});
pastSugar.consultation!.followUpPlans.push({ id: 'fu_1', instructions: 'HbA1c test, then review in 3 months', dueAt: iso(now0 + 80 * DAY) });
pastBp.consultation!.notes.push({
  id: 'nt_2',
  note: 'BP 160/100, headache for 2 days, no chest pain or weakness. Start amlodipine 5 mg. Home BP log daily. Return in 1 week.',
  authorId: DEMO_DOCTOR_ID,
  createdAt: rec(2),
});

// ───────── video visits (port of backend video.service / video.rules) ─────────

/** Google account each demo patient booked with */
const PATIENT_EMAILS: Record<string, string> = {
  pt_1: 'rahima.begum@gmail.com',
  pt_2: 'karim.uddin@gmail.com',
  pt_3: 'nusrat.jahan@gmail.com',
  pt_4: 'abdul.malek@gmail.com',
  pt_5: 'fatema.akter@gmail.com',
  pt_6: 'mizanur.rahman@gmail.com',
  pt_7: 'sharmin.sultana@gmail.com',
  pt_8: 'habibur.rahman@gmail.com',
  pt_9: 'ayesha.siddika@gmail.com',
  pt_10: 'tanvir.hasan@gmail.com',
};
const videos = new Map<string, { patientEmail: string; joinUrl: string | null; linkSetAt: number | null }>();
for (const a of appointments) {
  if (a.type === 'ONLINE') videos.set(a.id, { patientEmail: PATIENT_EMAILS[a.patientId], joinUrl: null, linkSetAt: null });
}

const CALL_STATUSES: ApptStatus[] = ['CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'];

function videoDenial(a: Appt): VideoState['blockedBy'] {
  if (a.type !== 'ONLINE') return 'NOT_ONLINE';
  if (a.status === 'REQUESTED') return 'NOT_CONFIRMED';
  if (!CALL_STATUSES.includes(a.status)) return 'VISIT_ENDED';
  // a queue: the doctor may call someone early, any time that day
  if (dhakaDay(Date.now()) < dhakaDay(new Date(a.startsAt).getTime())) return 'TOO_EARLY';
  return null;
}

/** the doctor's online visits in the same session, in booking order (cancelled left out) */
function dayQueue(a: Appt) {
  return mine()
    .filter((x) => x.type === 'ONLINE' && x.status !== 'CANCELLED' && x.startsAt === a.startsAt)
    .sort(bookingOrder);
}

/** booking order within a session, as the API numbers serials */
const bookingOrder = (x: Appt, y: Appt) => x.startsAt.localeCompare(y.startsAt) || x.createdAt.localeCompare(y.createdAt) || x.id.localeCompare(y.id);

/** a booking's serial: its place among the session's bookings that are not cancelled */
function serialOf(a: Appt): number | null {
  if (a.status === 'CANCELLED') return null;
  const same = mine().filter((x) => x.status !== 'CANCELLED' && x.startsAt === a.startsAt).sort(bookingOrder);
  return same.findIndex((x) => x.id === a.id) + 1;
}

function queueOf(a: Appt) {
  const q = dayQueue(a);
  const index = q.findIndex((x) => x.id === a.id);
  if (index < 0) return null;
  let serving: { serial: number; at: number } | null = null;
  q.forEach((x, i) => {
    const v = videos.get(x.id);
    if (v?.joinUrl && v.linkSetAt !== null && CALL_STATUSES.includes(x.status) && (!serving || v.linkSetAt >= serving.at)) serving = { serial: i + 1, at: v.linkSetAt };
  });
  const waiting: ApptStatus[] = ['REQUESTED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'];
  return {
    serial: index + 1,
    total: q.length,
    nowServing: (serving as { serial: number } | null)?.serial ?? null,
    ahead: q.slice(0, index).filter((x) => waiting.includes(x.status)).length,
  };
}

function nextOf(a: Appt) {
  const q = dayQueue(a);
  const index = q.findIndex((x) => x.id === a.id);
  const order = [...q.slice(index + 1), ...q.slice(0, Math.max(index, 0))];
  const next = order.find((x) => (x.status === 'CONFIRMED' || x.status === 'CHECKED_IN') && !videos.get(x.id)?.joinUrl);
  return next ? { appointmentId: next.id, serial: q.indexOf(next) + 1, patientName: patientById(next.patientId)!.fullName } : null;
}

function lastLinkOf(a: Appt) {
  const sent = dayQueue(a)
    .map((x) => videos.get(x.id))
    .filter((v): v is NonNullable<typeof v> => !!v?.joinUrl && v.linkSetAt !== null)
    .sort((x, y) => y.linkSetAt! - x.linkSetAt!);
  return sent[0]?.joinUrl ?? null;
}

const VIDEO_MESSAGES: Record<NonNullable<VideoState['blockedBy']>, string> = {
  NOT_ONLINE: 'This is an in-person visit',
  NOT_CONFIRMED: 'Confirm the appointment first',
  VISIT_ENDED: 'This visit is over',
  TOO_EARLY: 'You can send the link on the day of the visit',
  CALL_NOT_OPEN: 'The doctor has not given the link yet',
};

function videoView(a: Appt): VideoState {
  const v = videos.get(a.id);
  return {
    appointmentId: a.id,
    online: a.type === 'ONLINE',
    ready: !!v?.joinUrl,
    opensAt: iso(Date.parse(`${dhakaDay(new Date(a.startsAt).getTime())}T00:00:00+06:00`)),
    blockedBy: videoDenial(a),
    queue: a.type === 'ONLINE' ? queueOf(a) : null,
    patientEmail: v?.patientEmail ?? null,
    joinUrl: v?.joinUrl ?? null,
    next: a.type === 'ONLINE' ? nextOf(a) : null,
    lastLink: a.type === 'ONLINE' ? lastLinkOf(a) : null,
  };
}

export async function getVideo(appointmentId: string): Promise<VideoState> {
  await wait(250);
  return videoView(apptOrThrow(appointmentId));
}

export async function setVideoLink(appointmentId: string, link: string): Promise<VideoState> {
  await wait(500);
  const a = apptOrThrow(appointmentId);
  const denial = videoDenial(a);
  if (denial) throw conflict(denial, VIDEO_MESSAGES[denial]);
  const v = videos.get(a.id);
  if (!v) throw conflict('PATIENT_EMAIL_MISSING', 'The patient has not given an email for the video call yet');
  const joinUrl = parseMeetLink(link);
  if (!joinUrl) throw new ApiError(400, 'VALIDATION_ERROR', 'Paste a Google Meet link, like https://meet.google.com/abc-defg-hij');
  if (v.joinUrl !== joinUrl) {
    v.joinUrl = joinUrl;
    v.linkSetAt = Date.now();
  }
  return videoView(a);
}

// ───────── state machine (port of backend appointment.rules.ts, doctor side) ─────────

function allowed(a: Appt, now = Date.now()): ApptAction[] {
  const s = a.status;
  const toStart = (new Date(a.startsAt).getTime() - now) / MIN;
  const ended = now >= new Date(a.endsAt).getTime();
  const out: ApptAction[] = [];
  if (['REQUESTED', 'CONFIRMED', 'CHECKED_IN'].includes(s) && !ended) out.push('cancel');
  if (s === 'REQUESTED' && toStart > 0) out.push('confirm');
  if (s === 'CONFIRMED' && toStart <= CHECK_IN_OPENS_MINUTES && !ended) out.push('checkIn');
  // online visits are a queue: the doctor may start one any time that day
  const sameDayOnline = a.type === 'ONLINE' && dhakaDay(now) >= dhakaDay(new Date(a.startsAt).getTime());
  if ((s === 'CONFIRMED' || s === 'CHECKED_IN') && (toStart <= START_EARLY_MINUTES || sameDayOnline)) out.push('start');
  if (s === 'IN_PROGRESS') out.push('complete');
  if (s === 'CONFIRMED' && -toStart >= NO_SHOW_AFTER_MINUTES) out.push('noShow');
  if (s === 'IN_PROGRESS' || s === 'COMPLETED') out.push('addNote');
  return out;
}

function view(a: Appt): DoctorAppointment {
  const p = patientById(a.patientId)!;
  const doc = me();
  return clone({
    ...a,
    doctor: { id: doc.id, fullName: doc.fullName, specialties: doc.specialties },
    patient: { id: p.id, fullName: p.fullName, age: p.age, sex: p.sex },
    clinic: a.type === 'IN_PERSON' ? { id: 'cl_1', name: 'Popular Diagnostic, Dhanmondi', address: 'House 16, Road 2', city: 'Dhaka', phone: null } : null,
    consultation: a.consultation
      ? { ...a.consultation, prescriptions: prescriptions.filter((r) => r.appointmentId === a.id).map((r) => ({ id: r.id, status: r.status, issuedAt: r.issuedAt })) }
      : null,
    allowedActions: allowed(a),
    serial: serialOf(a),
    video: a.type === 'ONLINE' ? { ready: !!videos.get(a.id)?.joinUrl } : null,
  });
}

/** The demo patients and visits belong to the demo doctor; a newly registered doctor starts empty. */
const mine = () => (me().id === DEMO_DOCTOR_ID ? appointments : []);

function apptOrThrow(id: string) {
  const a = mine().find((x) => x.id === id);
  if (!a) throw notFound('Appointment');
  return a;
}

function enforce(a: Appt, action: ApptAction) {
  if (!allowed(a).includes(action)) {
    throw conflict('NOT_ALLOWED_NOW', `This action is not possible while the appointment is ${a.status.toLowerCase().replace('_', ' ')}`);
  }
}

/** Dhaka calendar day (YYYY-MM-DD) of an instant */
const dhakaDay = (ms: number) => new Date(ms + 6 * HOUR).toISOString().slice(0, 10);

export async function listAppointments(query: { date?: string; scope?: 'upcoming' | 'past' | 'all' } = {}): Promise<Paginated<DoctorAppointment>> {
  await wait(350);
  requireVerified();
  const now = Date.now();
  const active = ['REQUESTED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'];
  let rows = mine();
  if (query.date) rows = rows.filter((a) => dhakaDay(new Date(a.startsAt).getTime()) === query.date);
  // a patient who is waiting or being seen stays current even if their session has run over
  const current = (a: Appt) => a.status === 'CHECKED_IN' || a.status === 'IN_PROGRESS' || new Date(a.endsAt).getTime() > now - HOUR;
  if (query.scope === 'upcoming') rows = rows.filter((a) => active.includes(a.status) && current(a));
  else if (query.scope === 'past') rows = rows.filter((a) => !active.includes(a.status) || !current(a));
  const asc = Boolean(query.date) || query.scope === 'upcoming';
  const sorted = [...rows].sort((x, y) => (asc ? 1 : -1) * bookingOrder(x, y));
  return page(sorted.map(view));
}

export async function getAppointment(id: string): Promise<DoctorAppointment> {
  await wait(250);
  return view(apptOrThrow(id));
}

export async function actOn(id: string, action: 'confirm' | 'checkIn' | 'start' | 'noShow'): Promise<DoctorAppointment> {
  await wait(500);
  const a = apptOrThrow(id);
  enforce(a, action);
  const t = iso(Date.now());
  if (action === 'confirm') Object.assign(a, { status: 'CONFIRMED', confirmedAt: t });
  if (action === 'checkIn') Object.assign(a, { status: 'CHECKED_IN', checkedInAt: t });
  if (action === 'noShow') a.status = 'NO_SHOW';
  if (action === 'start') {
    a.status = 'IN_PROGRESS';
    a.consultation = { id: newId('cs'), status: 'IN_PROGRESS', startedAt: t, endedAt: null, followUpPlans: [], notes: a.consultation?.notes ?? [] };
  }
  return view(a);
}

export async function complete(id: string, body: CompleteRequest): Promise<DoctorAppointment> {
  await wait(600);
  const a = apptOrThrow(id);
  enforce(a, 'complete');
  const t = iso(Date.now());
  a.status = 'COMPLETED';
  a.completedAt = t;
  a.consultation = { ...a.consultation!, status: 'COMPLETED', endedAt: t };
  if (body.followUp) a.consultation.followUpPlans.push({ id: newId('fu'), instructions: body.followUp.instructions, dueAt: body.followUp.dueAt ?? null });
  return view(a);
}

export async function cancel(id: string, reason?: string): Promise<DoctorAppointment> {
  await wait(500);
  const a = apptOrThrow(id);
  enforce(a, 'cancel');
  Object.assign(a, { status: 'CANCELLED', cancelledAt: iso(Date.now()), cancellationReason: reason ?? null });
  return view(a);
}

export async function addNote(id: string, note: string): Promise<DoctorAppointment> {
  await wait(350);
  const a = apptOrThrow(id);
  enforce(a, 'addNote');
  a.consultation!.notes.push({ id: newId('nt'), note: note.trim(), authorId: me().id, createdAt: iso(Date.now()) });
  return view(a);
}

// ───────────────────────────── Intake ─────────────────────────────

const intakes = new Map<string, DoctorIntake>();
{
  const a = appointments.find((x) => x.status === 'IN_PROGRESS')!;
  const p = patientById(a.patientId)!;
  intakes.set(a.id, {
    id: 'in_1',
    appointmentId: a.id,
    status: 'SUBMITTED',
    language: 'bn',
    chiefComplaint: 'জ্বর আর কাশি, ৩ দিন ধরে',
    details: 'রাতে জ্বর বাড়ে, ১০২ পর্যন্ত। শুকনো কাশি।',
    questions: [
      { id: 'q1', text: 'Do you have shortness of breath?', kind: 'yes_no' },
      { id: 'q2', text: 'Have you taken any medicine for it?', kind: 'text' },
      { id: 'q3', text: 'Any sore throat or body ache?', kind: 'text' },
    ],
    answers: [
      { questionId: 'q1', answer: 'না' },
      { questionId: 'q2', answer: 'Napa 500, দিনে ৩ বার' },
      { questionId: 'q3', answer: 'গা ব্যথা আছে, গলা ব্যথা নেই' },
    ],
    submittedAt: iso(now0 - 3 * HOUR),
    updatedAt: iso(now0 - 3 * HOUR),
    summary: {
      summary: 'Fever for 3 days, up to 102°F, worse at night, with a dry cough and body ache. No shortness of breath. Taking paracetamol 500 mg three times a day.',
      keySymptoms: ['Fever up to 102°F, 3 days', 'Dry cough', 'Body ache'],
      patientConcerns: ['"Fever goes up at night"'],
      pointsToClarify: ['Any travel or sick contacts', 'Blood sugar control during the fever (known diabetes)'],
      redFlagsMentioned: [],
    },
    generatedByAi: true,
    redFlag: null,
    onRecord: {
      allergies: p.chart.allergies.map(({ allergen, reaction, severity, source }) => ({ allergen, reaction, severity, source })),
      medications: p.chart.medications.map(({ medicationName, strength, instructions, source }) => ({ medicationName, strength, instructions, source })),
      conditions: p.chart.conditions.map(({ conditionName, status, source }) => ({ conditionName, status, source })),
    },
  });
}

export async function getIntake(appointmentId: string): Promise<DoctorIntake> {
  await wait(300);
  apptOrThrow(appointmentId);
  const i = intakes.get(appointmentId);
  // doctors see it only after the patient submitted it
  if (!i || i.status !== 'SUBMITTED') throw notFound('Pre-visit form');
  return clone(i);
}

// ───────────────────────────── Prescriptions ─────────────────────────────

type Rx = Omit<Prescription, 'doctor' | 'patient' | 'allowedActions'> & { patientId: string };
const prescriptions: Rx[] = [
  {
    id: 'rx_1',
    patientId: 'pt_1',
    status: 'ISSUED',
    diagnosis: 'Type 2 diabetes',
    notes: 'Diet and walking 30 minutes a day.',
    issuedAt: rec(10),
    cancelledAt: null,
    cancellationReason: null,
    createdAt: rec(10),
    appointmentId: pastSugar.id,
    items: [{ id: 'ri_1', medicineName: 'Metformin', strength: '500 mg', dosage: '1 tablet', route: 'oral', frequency: '1+0+1', duration: '3 months', instructions: 'After meals' }],
  },
  {
    id: 'rx_2',
    patientId: 'pt_2',
    status: 'ISSUED',
    diagnosis: 'Essential hypertension',
    notes: null,
    issuedAt: rec(2),
    cancelledAt: null,
    cancellationReason: null,
    createdAt: rec(2),
    appointmentId: pastBp.id,
    items: [{ id: 'ri_2', medicineName: 'Amlodipine', strength: '5 mg', dosage: '1 tablet', route: 'oral', frequency: '1+0+0', duration: 'continue', instructions: null }],
  },
];

function rxView(r: Rx): Prescription {
  const p = patientById(r.patientId)!;
  const d = me();
  const actions: Prescription['allowedActions'] = r.status === 'DRAFT' ? ['update', 'issue', 'cancel'] : r.status === 'ISSUED' ? ['cancel'] : [];
  return clone({
    ...r,
    doctor: { id: d.id, fullName: d.fullName, registrationNumber: d.registrationNumber, specialties: d.specialties.map((s) => s.name) },
    patient: { id: p.id, fullName: p.fullName, age: p.age, sex: p.sex },
    allowedActions: actions,
  });
}

function rxOrThrow(id: string) {
  const r = prescriptions.find((x) => x.id === id);
  if (!r) throw notFound('Prescription');
  return r;
}

function checkBody(body: PrescriptionBody) {
  if (!body.items.length) throw new ApiError(400, 'VALIDATION_ERROR', 'Add at least one medicine');
  if (body.items.some((i) => !i.medicineName.trim() || !i.dosage.trim() || !i.frequency.trim())) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Each medicine needs a name, dose and frequency');
  }
}

const itemsFrom = (body: PrescriptionBody): Rx['items'] =>
  body.items.map((i) => ({
    id: newId('ri'),
    medicineName: i.medicineName.trim(),
    strength: i.strength?.trim() || null,
    dosage: i.dosage.trim(),
    route: i.route?.trim() || null,
    frequency: i.frequency.trim(),
    duration: i.duration?.trim() || null,
    instructions: i.instructions?.trim() || null,
  }));

export async function getPrescription(id: string): Promise<Prescription> {
  await wait(250);
  return rxView(rxOrThrow(id));
}

/** POST /appointments/:id/prescriptions: a draft, during or up to 7 days after the consultation */
export async function createPrescription(appointmentId: string, body: PrescriptionBody): Promise<Prescription> {
  await wait(600);
  const a = apptOrThrow(appointmentId);
  if (a.status !== 'IN_PROGRESS' && a.status !== 'COMPLETED') {
    throw conflict('NO_CONSULTATION', 'A prescription can be written once the consultation has started');
  }
  if (a.status === 'COMPLETED' && Date.now() - new Date(a.completedAt!).getTime() > 7 * DAY) {
    throw conflict('PRESCRIBE_WINDOW_CLOSED', 'Prescriptions can be written up to 7 days after the consultation');
  }
  checkBody(body);
  const r: Rx = {
    id: newId('rx'),
    patientId: a.patientId,
    status: 'DRAFT',
    diagnosis: body.diagnosis?.trim() || null,
    notes: body.notes?.trim() || null,
    issuedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    createdAt: iso(Date.now()),
    appointmentId,
    items: itemsFrom(body),
  };
  prescriptions.push(r);
  return rxView(r);
}

export async function updatePrescription(id: string, body: PrescriptionBody): Promise<Prescription> {
  await wait(500);
  const r = rxOrThrow(id);
  if (r.status !== 'DRAFT') throw conflict('NOT_A_DRAFT', 'Only a draft can be changed');
  checkBody(body);
  Object.assign(r, { diagnosis: body.diagnosis?.trim() || null, notes: body.notes?.trim() || null, items: itemsFrom(body) });
  return rxView(r);
}

export async function issuePrescription(id: string): Promise<Prescription> {
  await wait(600);
  const r = rxOrThrow(id);
  if (r.status !== 'DRAFT') throw conflict('NOT_A_DRAFT', 'Only a draft can be issued');
  r.status = 'ISSUED';
  r.issuedAt = iso(Date.now());
  return rxView(r);
}

export async function cancelPrescription(id: string, reason?: string): Promise<Prescription> {
  await wait(500);
  const r = rxOrThrow(id);
  if (r.status === 'CANCELLED') throw conflict('ALREADY_CANCELLED', 'This prescription is already cancelled');
  Object.assign(r, { status: 'CANCELLED', cancelledAt: iso(Date.now()), cancellationReason: reason ?? null });
  return rxView(r);
}

// ───────────────────────────── After-visit summary ─────────────────────────────

const summaries = new Map<string, VisitSummary>();
const DISCLAIMER = {
  bn: 'এই সারাংশ আপনার ডাক্তারের লেখা থেকে তৈরি এবং তিনি যাচাই করেছেন। প্রশ্ন থাকলে ডাক্তারকে জিজ্ঞেস করুন।',
  en: 'This summary was prepared from your doctor’s notes and checked by them. Ask your doctor if anything is unclear.',
};

export async function getSummary(appointmentId: string): Promise<VisitSummary> {
  await wait(250);
  apptOrThrow(appointmentId);
  const s = summaries.get(appointmentId);
  if (!s) throw notFound('Visit summary');
  return clone(s);
}

/** Demo AI: builds the draft from the doctor's own notes only (the real model is told the same). */
export async function generateSummary(appointmentId: string, language: 'bn' | 'en' = 'bn'): Promise<VisitSummary> {
  await wait(1400);
  const a = apptOrThrow(appointmentId);
  if (a.status !== 'IN_PROGRESS' && a.status !== 'COMPLETED') throw conflict('NO_CONSULTATION', 'Write notes during the consultation first');
  const notes = a.consultation?.notes ?? [];
  if (!notes.length) throw conflict('NO_NOTES', 'Add your consultation notes first. The summary is written from them.');
  const existing = summaries.get(appointmentId);
  if (existing?.status === 'PUBLISHED') throw conflict('SUMMARY_PUBLISHED', 'This summary is already published');
  const rx = prescriptions.filter((r) => r.appointmentId === appointmentId && r.status === 'ISSUED');
  const first = notes[0].note;
  const s: VisitSummary = {
    id: existing?.id ?? newId('vs'),
    appointmentId,
    status: 'DRAFT',
    language,
    doctor: { fullName: me().fullName },
    overview:
      language === 'bn'
        ? `আপনি এসেছিলেন: ${a.reason ?? 'চেকআপ'}। ডাক্তার যা দেখেছেন: ${first}`
        : `You came in for: ${a.reason ?? 'a check-up'}. What the doctor found: ${first}`,
    diagnosis: rx[0]?.diagnosis ?? '',
    advice: notes.slice(1).map((n) => n.note),
    followUp: a.consultation?.followUpPlans[0]?.instructions ?? '',
    warningSigns: [],
    medicines: rx.flatMap((r) =>
      r.items.map((i) => ({
        prescriptionItemId: i.id,
        name: i.medicineName,
        strength: i.strength,
        route: i.route,
        dose: { text: [i.dosage, i.frequency, i.duration].filter(Boolean).join(', ') },
      })),
    ),
    generatedByAi: true,
    editedByDoctor: false,
    reviewedByDoctor: false,
    publishedAt: null,
    updatedAt: iso(Date.now()),
    disclaimer: DISCLAIMER[language],
  };
  summaries.set(appointmentId, s);
  return clone(s);
}

export async function updateSummary(appointmentId: string, patch: UpdateSummaryRequest): Promise<VisitSummary> {
  await wait(400);
  const s = summaries.get(appointmentId);
  if (!s) throw notFound('Visit summary');
  if (s.status === 'PUBLISHED') throw conflict('SUMMARY_PUBLISHED', 'A published summary cannot be changed');
  Object.assign(s, patch, { editedByDoctor: true, updatedAt: iso(Date.now()) });
  return clone(s);
}

export async function publishSummary(appointmentId: string): Promise<VisitSummary> {
  await wait(500);
  const s = summaries.get(appointmentId);
  if (!s) throw notFound('Visit summary');
  if (s.status === 'PUBLISHED') throw conflict('SUMMARY_PUBLISHED', 'This summary is already published');
  if (!s.overview.trim()) throw new ApiError(400, 'VALIDATION_ERROR', 'Write an overview before publishing');
  Object.assign(s, { status: 'PUBLISHED', reviewedByDoctor: true, publishedAt: iso(Date.now()), updatedAt: iso(Date.now()) });
  return clone(s);
}

// ───────────────────────────── Patients ─────────────────────────────

export async function listPatients(q?: string): Promise<Paginated<MyPatient>> {
  await wait(350);
  requireVerified();
  const now = Date.now();
  const active = ['REQUESTED', 'CONFIRMED', 'CHECKED_IN', 'IN_PROGRESS'];
  const items = patients
    .filter((p) => mine().some((a) => a.patientId === p.id && a.status !== 'CANCELLED'))
    .filter((p) => !q || p.fullName.toLowerCase().includes(q.trim().toLowerCase()))
    .map((p) => {
      const mine = appointments.filter((a) => a.patientId === p.id && a.status !== 'CANCELLED');
      const done = mine.filter((a) => a.status === 'COMPLETED').sort((x, y) => y.startsAt.localeCompare(x.startsAt));
      const next = mine
        .filter((a) => active.includes(a.status) && new Date(a.startsAt).getTime() >= now)
        .sort((x, y) => x.startsAt.localeCompare(y.startsAt))[0];
      return { id: p.id, fullName: p.fullName, age: p.age, sex: p.sex, visits: done.length, lastVisitAt: done[0]?.startsAt ?? null, nextVisitAt: next?.startsAt ?? null };
    })
    .sort((x, y) => x.fullName.localeCompare(y.fullName));
  return page(items);
}

/** Same care window as the backend: 24 h before a confirmed visit, during one, or 7 days after completion. */
function careAppointment(patientId: string, now = Date.now()) {
  return mine().find((a) => {
    if (a.patientId !== patientId) return false;
    const start = new Date(a.startsAt).getTime();
    if (a.status === 'CHECKED_IN' || a.status === 'IN_PROGRESS') return true;
    if (a.status === 'CONFIRMED') return Math.abs(start - now) <= CARE_BEFORE;
    if (a.status === 'COMPLETED') return now - new Date(a.completedAt!).getTime() <= CARE_AFTER;
    return false;
  });
}

export async function getPatientChart(patientId: string): Promise<PatientChart> {
  await wait(450);
  requireVerified();
  const p = patientById(patientId);
  const via = p && careAppointment(p.id);
  if (!p || !via) throw new ApiError(404, 'NO_CARE_RELATIONSHIP', 'No current appointment with this patient');
  return clone({
    patient: { id: p.id, fullName: p.fullName, age: p.age, sex: p.sex, bloodGroup: p.bloodGroup, bloodGroupVerified: false },
    ...p.chart,
    visits: appointments
      .filter((a) => a.patientId === p.id)
      .sort((x, y) => y.startsAt.localeCompare(x.startsAt))
      .map(({ id, startsAt, status, type, reason, completedAt }) => ({ id, startsAt, status, type, reason, completedAt })),
    prescriptions: prescriptions
      .filter((r) => r.patientId === p.id && r.issuedAt)
      .sort((x, y) => y.issuedAt!.localeCompare(x.issuedAt!))
      .map((r) => ({ id: r.id, status: r.status, diagnosis: r.diagnosis, issuedAt: r.issuedAt!, itemCount: r.items.length })),
    sharedRecords: p.id === 'pt_1' ? 2 : 0,
    accessVia: via.id,
  });
}
