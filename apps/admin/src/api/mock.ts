/**
 * Demo implementation of the admin API, used while VITE_API_URL is empty.
 * In-memory only: a page reload starts over. Names and numbers are made up.
 */
import { DOC_LABEL, missingPapers } from '@/labels';
import { aiIncidents, ALL_PERMISSIONS, getSpecialties, tickets } from './mock-modules';
import { actor, audit, clone, DAY, iso, log, newId, notFound, now, setSession, wait } from './mock-util';
import type {
  AddDoctorInput,
  AdminAppointment,
  DocumentKind,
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

/** calendar day in Bangladesh time, YYYY-MM-DD */
const ymd = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d);

const FIRST = ['Rakib', 'Nasrin', 'Tanvir', 'Farhana', 'Sabbir', 'Mitu', 'Arif', 'Sadia', 'Imran', 'Jannat', 'Mahfuz', 'Rumana', 'Shakil', 'Tania', 'Hasan', 'Lamia'];
const LAST = ['Ahmed', 'Hossain', 'Islam', 'Rahman', 'Chowdhury', 'Akter', 'Karim', 'Sultana', 'Uddin', 'Begum'];
const SPECIALTIES = ['General medicine', 'Cardiology', 'Pediatrics', 'Gynecology', 'Dermatology', 'Orthopedics', 'ENT', 'Psychiatry'];
const phone = () => `+8801${pick(['3', '5', '6', '7', '8', '9'])}${String(int(10000000, 99999999))}`;
const fullName = () => `${pick(FIRST)} ${pick(LAST)}`;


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
      { id: 'd2', name: 'FCPS degree.jpg', kind: 'specialist_degree', url: null },
      { id: 'd2a', name: 'NID front.jpg', kind: 'nid_front', url: null },
      { id: 'd2b', name: 'NID back.jpg', kind: 'nid_back', url: null },
      { id: 'd3', name: 'Profile photo.jpg', kind: 'photo', url: null },
    ],
    isSpecialist: true,
    specialistDegree: 'FCPS (Gynaecology)',
    source: 'app',
    addedBy: null,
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
      { id: 'd5', name: 'MD certificate.pdf', kind: 'specialist_degree', url: null },
      { id: 'd6', name: 'NID front.jpg', kind: 'nid_front', url: null },
    ],
    isSpecialist: true,
    specialistDegree: 'MD (Cardiology)',
    source: 'app',
    addedBy: null,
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
      { id: 'd7a', name: 'NID front.jpg', kind: 'nid_front', url: null },
      { id: 'd7b', name: 'NID back.jpg', kind: 'nid_back', url: null },
      { id: 'd8', name: 'Selfie.jpg', kind: 'photo', url: null },
    ],
    isSpecialist: false,
    specialistDegree: null,
    source: 'app',
    addedBy: null,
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
    isSpecialist: true,
    specialistDegree: 'MS (Orthopaedics)',
    source: 'admin',
    addedBy: 'Shapla Admin',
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
    documents: [
      { id: 'd10', name: 'BMDC certificate.pdf', kind: 'bmdc_certificate', url: null },
      { id: 'd10a', name: 'NID front.jpg', kind: 'nid_front', url: null },
      { id: 'd10b', name: 'NID back.jpg', kind: 'nid_back', url: null },
      { id: 'd10c', name: 'DDV certificate.pdf', kind: 'specialist_degree', url: null },
    ],
    isSpecialist: true,
    specialistDegree: 'DDV',
    source: 'app',
    addedBy: null,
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
    isSpecialist: false,
    specialistDegree: null,
    source: 'app',
    addedBy: null,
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

// ───────── endpoints ─────────

export const DEMO_ADMIN = { email: 'admin@aihealthcare.test', password: 'Admin@123' };

export async function login(email: string, password: string): Promise<AdminSession> {
  await wait(500);
  if (email.trim().toLowerCase() !== DEMO_ADMIN.email || password !== DEMO_ADMIN.password) throw new Error('Wrong email or password');
  const session: AdminSession = { name: 'Shapla Admin', email: DEMO_ADMIN.email, token: 'demo-token', roles: ['ADMIN'], permissions: [...ALL_PERMISSIONS] };
  setSession(session);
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
      openTickets: tickets.filter((t) => t.status !== 'resolved').length,
      openIncidents: aiIncidents.filter((i) => i.status !== 'resolved').length,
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
  // like the API: no approval until the papers are in
  const missing = body.decision === 'approved' ? missingPapers(v) : [];
  if (missing.length) throw new Error(`Upload these papers before approving: ${missing.map((k) => DOC_LABEL[k]).join(', ')}`);
  v.status = body.decision;
  v.review = { reviewer: actor(), at: new Date().toISOString(), reason: body.reason };
  log(`doctor.verify.${body.decision}`, v.doctorName, body.reason);
  return clone(v);
}

/** a doctor met in person: account with a temporary password, application waiting for review */
export async function addDoctor(input: AddDoctorInput): Promise<DoctorVerification> {
  await wait(600);
  const phone = input.phone.replace(/\s+/g, '');
  if (users.some((u) => u.phone === phone) || verifications.some((v) => v.phone === phone)) {
    throw new Error('An account with this phone number already exists');
  }
  if (verifications.some((v) => v.submitted.bmdcNumber.toLowerCase() === input.bmdcNumber.trim().toLowerCase())) {
    throw new Error('Another doctor already has this BMDC number');
  }
  const specialty = (await getSpecialties()).find((x) => x.id === input.specialtyId);
  if (!specialty) throw new Error('Choose a specialty');
  const name = input.fullName.trim().replace(/^Dr\.?\s*/i, '');
  const userId = newId('u');
  users.unshift({ id: userId, name: `Dr. ${name}`, phone, email: input.email, role: 'doctor', status: 'pending', createdAt: new Date().toISOString(), lastActiveAt: null });
  const v: DoctorVerification = {
    id: newId('v'),
    doctorId: userId,
    doctorName: `Dr. ${name}`,
    phone,
    specialty: specialty.nameEn,
    submitted: { name, bmdcNumber: input.bmdcNumber.trim(), qualification: input.isSpecialist ? `MBBS, ${input.specialistDegree}` : 'MBBS' },
    documents: [],
    isSpecialist: input.isSpecialist,
    specialistDegree: input.isSpecialist ? input.specialistDegree : null,
    source: 'admin',
    addedBy: actor(),
    submittedAt: new Date().toISOString(),
    status: 'pending',
    ai: null,
    review: null,
  };
  verifications.unshift(v);
  // never the password
  log('doctor.created', v.doctorName, `Added in person with BMDC ${v.submitted.bmdcNumber}; must change the temporary password on first login`);
  return clone(v);
}

/** attach a paper to an application (demo: kept as a link to the file in this browser) */
export async function uploadPaper(verificationId: string, kind: DocumentKind, file: File): Promise<DoctorVerification> {
  await wait(500);
  const v = verifications.find((x) => x.id === verificationId);
  if (!v) throw notFound('Application');
  if (v.status !== 'pending') throw new Error('Papers can be added only while the application is pending');
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) throw new Error('Use a PDF, JPG or PNG file');
  if (file.size > 10 * 1024 * 1024) throw new Error('Files must be 10 MB or smaller');
  if (kind === 'specialist_degree' && !v.isSpecialist) throw new Error('This application does not claim a specialist degree');
  v.documents = [...v.documents.filter((d) => d.kind !== kind), { id: newId('d'), name: file.name, kind, url: URL.createObjectURL(file) }];
  log('doctor.paper.uploaded', v.doctorName, DOC_LABEL[kind]);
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
