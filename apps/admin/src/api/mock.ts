/**
 * Demo implementation of the admin API, used while VITE_API_URL is empty.
 * In-memory only: a page reload starts over. Names and numbers are made up.
 */
import type {
  AdminAppointment,
  AdminSession,
  AdminUser,
  AuditLog,
  DoctorVerification,
  ModeratedReview,
  ModerateReview,
  Overview,
  SetUserStatus,
  VerifyDecision,
} from './types';

const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));

/** small deterministic PRNG so the demo data is the same on every load */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
const rand = rng(42);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));

const DAY = 86_400_000;
const now = Date.now();
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
/** calendar day in Bangladesh time, YYYY-MM-DD */
const ymd = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d);

const FIRST = ['Rakib', 'Nasrin', 'Tanvir', 'Farhana', 'Sabbir', 'Mitu', 'Arif', 'Sadia', 'Imran', 'Jannat', 'Mahfuz', 'Rumana', 'Shakil', 'Tania', 'Hasan', 'Lamia'];
const LAST = ['Ahmed', 'Hossain', 'Islam', 'Rahman', 'Chowdhury', 'Akter', 'Karim', 'Sultana', 'Uddin', 'Begum'];
const SPECIALTIES = ['General medicine', 'Cardiology', 'Pediatrics', 'Gynecology', 'Dermatology', 'Orthopedics', 'ENT', 'Psychiatry'];
const phone = () => `+8801${pick(['3', '5', '6', '7', '8', '9'])}${String(int(10000000, 99999999))}`;
const fullName = () => `${pick(FIRST)} ${pick(LAST)}`;

let session: AdminSession | null = null;
const actor = () => session?.name ?? 'Admin';

// ───────── users ─────────

const users: AdminUser[] = Array.from({ length: 64 }, (_, i) => {
  const role = i % 5 === 0 ? 'doctor' : 'patient';
  const name = role === 'doctor' ? `Dr. ${fullName()}` : fullName();
  const created = int(1, 200) * DAY;
  return {
    id: `u_${(1000 + i).toString(36)}`,
    name,
    phone: phone(),
    email: rand() > 0.5 ? `${name.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '')}@example.com` : null,
    role,
    status: i % 17 === 3 ? 'suspended' : role === 'doctor' && i % 3 === 0 ? 'pending' : 'active',
    createdAt: iso(created),
    lastActiveAt: rand() > 0.15 ? iso(int(0, Math.min(60, created / DAY)) * DAY + int(0, 20) * 3_600_000) : null,
  } satisfies AdminUser;
});
users.unshift({ id: 'u_admin', name: 'Shapla Admin', phone: '+8801700000000', email: 'admin@aihealthcare.test', role: 'admin', status: 'active', createdAt: iso(300 * DAY), lastActiveAt: iso(0) });

// ───────── doctor verifications (§4.14) ─────────

const verifications: DoctorVerification[] = [
  {
    id: 'v1',
    doctorId: 'u_d1',
    doctorName: 'Dr. Farhana Islam',
    phone: '+8801711223344',
    specialty: 'Gynecology',
    submitted: { name: 'Farhana Islam', bmdcNumber: 'A-61234', qualification: 'MBBS, FCPS (Gynae)' },
    documents: [
      { id: 'd1', name: 'BMDC certificate.pdf', kind: 'bmdc_certificate', url: null },
      { id: 'd2', name: 'FCPS degree.jpg', kind: 'degree', url: null },
      { id: 'd3', name: 'Profile photo.jpg', kind: 'photo', url: null },
    ],
    submittedAt: iso(2 * 3_600_000),
    status: 'pending',
    ai: {
      extracted: { name: 'Farhana Islam', bmdcNumber: 'A-61234', qualification: 'MBBS, FCPS', registrationExpiry: '2029-06-30' },
      checks: [
        { field: 'name', result: 'match', note: 'Name on certificate matches the application.' },
        { field: 'bmdc_number', result: 'match', note: 'Number on certificate matches the application.' },
        { field: 'expiry', result: 'match', note: 'Registration valid until 30 Jun 2029.' },
        { field: 'registry', result: 'unavailable', note: 'No permitted BMDC registry lookup is configured. Check manually.' },
      ],
      modelVersion: 'ocr-2026.11',
    },
    review: null,
  },
  {
    id: 'v2',
    doctorId: 'u_d2',
    doctorName: 'Dr. Tanvir Rahman',
    phone: '+8801819988776',
    specialty: 'Cardiology',
    submitted: { name: 'Tanvir Rahman', bmdcNumber: 'A-48817', qualification: 'MBBS, MD (Cardiology)' },
    documents: [
      { id: 'd4', name: 'BMDC.jpg', kind: 'bmdc_certificate', url: null },
      { id: 'd5', name: 'MD certificate.pdf', kind: 'degree', url: null },
      { id: 'd6', name: 'NID front.jpg', kind: 'national_id', url: null },
    ],
    submittedAt: iso(9 * 3_600_000),
    status: 'pending',
    ai: {
      extracted: { name: 'Tanvir Rahman', bmdcNumber: 'A-48871', qualification: 'MBBS, MD', registrationExpiry: '2026-10-31' },
      checks: [
        { field: 'name', result: 'match', note: 'Name on certificate matches the application.' },
        { field: 'bmdc_number', result: 'mismatch', note: 'Certificate reads A-48871, application says A-48817 (digits swapped?).' },
        { field: 'expiry', result: 'mismatch', note: 'Registration expired on 31 Oct 2026.' },
        { field: 'registry', result: 'unavailable', note: 'No permitted BMDC registry lookup is configured. Check manually.' },
      ],
      modelVersion: 'ocr-2026.11',
    },
    review: null,
  },
  {
    id: 'v3',
    doctorId: 'u_d3',
    doctorName: 'Dr. Sadia Chowdhury',
    phone: '+8801556677889',
    specialty: 'Pediatrics',
    submitted: { name: 'Sadia Chowdhury', bmdcNumber: 'A-70021', qualification: 'MBBS, DCH' },
    documents: [
      { id: 'd7', name: 'BMDC certificate.jpg', kind: 'bmdc_certificate', url: null },
      { id: 'd8', name: 'Selfie.jpg', kind: 'photo', url: null },
    ],
    submittedAt: iso(1 * DAY + 4 * 3_600_000),
    status: 'pending',
    ai: {
      extracted: { name: 'Sadia Chowdhury', bmdcNumber: 'A-70021', qualification: null, registrationExpiry: '2028-01-15' },
      checks: [
        { field: 'name', result: 'match', note: 'Name on certificate matches the application.' },
        { field: 'bmdc_number', result: 'match', note: 'Number on certificate matches the application.' },
        { field: 'photo', result: 'mismatch', note: 'Face in the selfie may not match the certificate photo (low confidence).' },
        { field: 'registry', result: 'unavailable', note: 'No permitted BMDC registry lookup is configured. Check manually.' },
      ],
      modelVersion: 'ocr-2026.11',
    },
    review: null,
  },
  {
    id: 'v4',
    doctorId: 'u_d4',
    doctorName: 'Dr. Imran Hossain',
    phone: '+8801922334455',
    specialty: 'Orthopedics',
    submitted: { name: 'Imran Hossain', bmdcNumber: 'A-55410', qualification: 'MBBS, MS (Ortho)' },
    documents: [{ id: 'd9', name: 'BMDC scan.pdf', kind: 'bmdc_certificate', url: null }],
    submittedAt: iso(2 * DAY),
    status: 'pending',
    ai: null, // OCR could not read the scan
    review: null,
  },
  {
    id: 'v5',
    doctorId: 'u_d5',
    doctorName: 'Dr. Mitu Akter',
    phone: '+8801633445566',
    specialty: 'Dermatology',
    submitted: { name: 'Mitu Akter', bmdcNumber: 'A-66302', qualification: 'MBBS, DDV' },
    documents: [{ id: 'd10', name: 'BMDC certificate.pdf', kind: 'bmdc_certificate', url: null }],
    submittedAt: iso(6 * DAY),
    status: 'approved',
    ai: {
      extracted: { name: 'Mitu Akter', bmdcNumber: 'A-66302', qualification: 'MBBS, DDV', registrationExpiry: '2030-03-31' },
      checks: [
        { field: 'name', result: 'match', note: 'Matches.' },
        { field: 'bmdc_number', result: 'match', note: 'Matches.' },
        { field: 'expiry', result: 'match', note: 'Valid until 31 Mar 2030.' },
      ],
      modelVersion: 'ocr-2026.11',
    },
    review: { reviewer: 'Shapla Admin', at: iso(5 * DAY), reason: 'Certificate checked against BMDC website manually.' },
  },
  {
    id: 'v6',
    doctorId: 'u_d6',
    doctorName: 'Dr. Arif Karim',
    phone: '+8801344556677',
    specialty: 'General medicine',
    submitted: { name: 'Arif Karim', bmdcNumber: 'A-39005', qualification: 'MBBS' },
    documents: [{ id: 'd11', name: 'certificate.png', kind: 'bmdc_certificate', url: null }],
    submittedAt: iso(9 * DAY),
    status: 'rejected',
    ai: {
      extracted: { name: 'Arifur Rahman', bmdcNumber: 'A-39005', qualification: 'MBBS', registrationExpiry: '2027-08-01' },
      checks: [
        { field: 'name', result: 'mismatch', note: 'Certificate name "Arifur Rahman" differs from "Arif Karim".' },
        { field: 'bmdc_number', result: 'match', note: 'Matches.' },
      ],
      modelVersion: 'ocr-2026.10',
    },
    review: { reviewer: 'Shapla Admin', at: iso(8 * DAY), reason: 'Certificate belongs to a different doctor.' },
  },
];

// ───────── reviews (§4.15) ─────────

const reviews: ModeratedReview[] = [
  {
    id: 'rv1',
    doctorName: 'Dr. Kamrul Islam',
    patientLabel: 'Patient #4821',
    rating: 1,
    text: 'Worst doctor ever, total [insult removed]. Do not go to him!!!',
    createdAt: iso(3 * 3_600_000),
    verifiedAppointment: true,
    status: 'flagged',
    flags: [{ kind: 'abusive', source: 'ai', detail: 'Insulting language (Banglish).' }],
    moderation: null,
  },
  {
    id: 'rv2',
    doctorName: 'Dr. Nasrin Sultana',
    patientLabel: 'Patient #1190',
    rating: 5,
    text: 'Very kind doctor. You can call her personal number 01711-XXXXXX any time.',
    createdAt: iso(7 * 3_600_000),
    verifiedAppointment: true,
    status: 'flagged',
    flags: [{ kind: 'personal_data', source: 'ai', detail: 'Contains a phone number.' }],
    moderation: null,
  },
  ...Array.from({ length: 4 }, (_, i): ModeratedReview => ({
    id: `rv-burst-${i}`,
    doctorName: 'Dr. Hasan Uddin',
    patientLabel: `Patient #${7700 + i}`,
    rating: 5,
    text: 'Best doctor in Dhaka, highly recommended!',
    createdAt: iso((20 + i * 7) * 60_000),
    verifiedAppointment: i === 0,
    status: 'flagged',
    flags: [
      { kind: 'burst', source: 'rule', detail: '4 five-star reviews for this doctor within 30 minutes.' },
      { kind: 'duplicate_text', source: 'rule', detail: 'Same text as 3 other reviews.' },
      ...(i > 0 ? [{ kind: 'new_account' as const, source: 'rule' as const, detail: 'Account created today.' }] : []),
      ...(i > 1 ? [{ kind: 'same_device' as const, source: 'rule' as const, detail: 'Same device as Patient #7701.' }] : []),
    ],
    moderation: null,
  })),
  {
    id: 'rv3',
    doctorName: 'Dr. Rumana Begum',
    patientLabel: 'Patient #3302',
    rating: 2,
    text: 'Had to wait 2 hours past my slot and the consultation felt rushed.',
    createdAt: iso(1 * DAY),
    verifiedAppointment: true,
    status: 'flagged',
    flags: [{ kind: 'doctor_report', source: 'doctor', detail: 'Doctor reported: "This is unfair."' }],
    moderation: null,
  },
  {
    id: 'rv4',
    doctorName: 'Dr. Shakil Ahmed',
    patientLabel: 'Patient #2018',
    rating: 4,
    text: 'Explained everything clearly. Clinic was a bit crowded.',
    createdAt: iso(3 * DAY),
    verifiedAppointment: true,
    status: 'published',
    flags: [],
    moderation: null,
  },
  {
    id: 'rv5',
    doctorName: 'Dr. Lamia Rahman',
    patientLabel: 'Patient #5530',
    rating: 1,
    text: '[removed: contained a home address]',
    createdAt: iso(5 * DAY),
    verifiedAppointment: true,
    status: 'hidden',
    flags: [{ kind: 'personal_data', source: 'ai', detail: 'Contains a home address.' }],
    moderation: { moderator: 'Shapla Admin', at: iso(4 * DAY), reason: 'Personal data of the doctor.' },
  },
];

// ───────── appointments ─────────

const doctorsForAppts = users.filter((u) => u.role === 'doctor');
const appointments: AdminAppointment[] = Array.from({ length: 180 }, (_, i) => {
  const dayOffset = int(-13, 6); // past two weeks + next week
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(int(9, 21), pick([0, 15, 30, 45]), 0, 0);
  const past = d.getTime() < now;
  const r = rand();
  const status: AdminAppointment['status'] = past ? (r < 0.78 ? 'completed' : r < 0.92 ? 'cancelled' : 'no_show') : r < 0.9 ? 'booked' : 'cancelled';
  const doc = pick(doctorsForAppts);
  return {
    id: `a_${(5000 + i).toString(36)}`,
    patientLabel: `Patient #${int(1000, 9999)}`,
    doctorName: doc.name,
    specialty: pick(SPECIALTIES),
    startsAt: d.toISOString(),
    type: rand() > 0.6 ? ('video' as const) : ('in_person' as const),
    status,
    fee: pick([500, 700, 800, 1000, 1200, 1500]),
  };
}).sort((a, b) => b.startsAt.localeCompare(a.startsAt));

// ───────── audit ─────────

const audit: AuditLog[] = [
  { id: 'al3', at: iso(4 * DAY), actor: 'Shapla Admin', action: 'review.hidden', target: 'Review rv5', detail: 'Personal data of the doctor.', ip: '103.112.4.20' },
  { id: 'al2', at: iso(5 * DAY), actor: 'Shapla Admin', action: 'doctor.verify.approved', target: 'Dr. Mitu Akter', detail: 'Certificate checked against BMDC website manually.', ip: '103.112.4.20' },
  { id: 'al1', at: iso(8 * DAY), actor: 'Shapla Admin', action: 'doctor.verify.rejected', target: 'Dr. Arif Karim', detail: 'Certificate belongs to a different doctor.', ip: '103.112.4.20' },
];
const log = (action: string, target: string, detail: string) =>
  audit.unshift({ id: `al_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`, at: new Date().toISOString(), actor: actor(), action, target, detail, ip: '127.0.0.1 (demo)' });

const notFound = (what: string) => new Error(`${what} not found`);
const clone = <T,>(x: T): T => structuredClone(x);

// ───────── endpoints ─────────

export const DEMO_ADMIN = { email: 'admin@aihealthcare.test', password: 'Admin@123' };

export async function login(email: string, password: string): Promise<AdminSession> {
  await wait(500);
  if (email.trim().toLowerCase() !== DEMO_ADMIN.email || password !== DEMO_ADMIN.password) throw new Error('Wrong email or password');
  session = { name: 'Shapla Admin', email: DEMO_ADMIN.email, token: 'demo-token' };
  log('auth.login', 'Admin console', 'Signed in');
  return session;
}

export async function getOverview(): Promise<Overview> {
  await wait();
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (13 - i));
    return ymd(d);
  });
  const today = ymd(new Date(now));
  return {
    totals: {
      patients: users.filter((u) => u.role === 'patient').length + 12_340,
      doctors: users.filter((u) => u.role === 'doctor' && u.status === 'active').length + 410,
      pendingVerifications: verifications.filter((v) => v.status === 'pending').length,
      flaggedReviews: reviews.filter((r) => r.status === 'flagged').length,
      appointmentsToday: appointments.filter((a) => ymd(new Date(a.startsAt)) === today).length,
      activeUsers7d: users.filter((u) => u.lastActiveAt && now - new Date(u.lastActiveAt).getTime() < 7 * DAY).length + 3_120,
    },
    appointmentsByDay: days.map((date) => {
      const day = appointments.filter((a) => ymd(new Date(a.startsAt)) === date && new Date(a.startsAt).getTime() < now);
      return {
        date,
        completed: day.filter((a) => a.status === 'completed').length,
        cancelled: day.filter((a) => a.status === 'cancelled').length,
        noShow: day.filter((a) => a.status === 'no_show').length,
      };
    }),
    signupsByDay: days.map((date, i) => ({ date, patients: 30 + ((i * 7) % 11) * 3 + (i > 9 ? 12 : 0), doctors: 1 + (i % 4 === 0 ? 2 : i % 3) })),
  };
}

export async function getUsers(): Promise<AdminUser[]> {
  await wait();
  return clone(users);
}

export async function setUserStatus(id: string, body: SetUserStatus): Promise<AdminUser> {
  await wait();
  const u = users.find((x) => x.id === id);
  if (!u) throw notFound('User');
  if (u.role === 'admin') throw new Error('Admin accounts cannot be suspended here');
  u.status = body.status;
  log(body.status === 'suspended' ? 'user.suspended' : 'user.reactivated', u.name, body.reason);
  return clone(u);
}

export async function getVerifications(): Promise<DoctorVerification[]> {
  await wait();
  return clone(verifications);
}

export async function verifyDoctor(id: string, body: VerifyDecision): Promise<DoctorVerification> {
  await wait(500);
  const v = verifications.find((x) => x.id === id);
  if (!v) throw notFound('Application');
  if (v.status !== 'pending') throw new Error('This application was already decided');
  v.status = body.decision;
  v.review = { reviewer: actor(), at: new Date().toISOString(), reason: body.reason };
  log(`doctor.verify.${body.decision}`, v.doctorName, body.reason);
  return clone(v);
}

export async function getReviews(): Promise<ModeratedReview[]> {
  await wait();
  return clone(reviews);
}

export async function moderateReview(id: string, body: ModerateReview): Promise<ModeratedReview> {
  await wait();
  const r = reviews.find((x) => x.id === id);
  if (!r) throw notFound('Review');
  r.status = body.status;
  r.moderation = { moderator: actor(), at: new Date().toISOString(), reason: body.reason };
  log(`review.${body.status}`, `Review of ${r.doctorName} by ${r.patientLabel}`, body.reason);
  return clone(r);
}

export async function getAppointments(): Promise<AdminAppointment[]> {
  await wait();
  return clone(appointments);
}

export async function getAuditLogs(): Promise<AuditLog[]> {
  await wait();
  return clone(audit);
}
