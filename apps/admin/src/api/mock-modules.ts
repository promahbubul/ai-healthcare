/**
 * Demo data + endpoints for clinics, support, AI sources, AI incidents,
 * notification templates, roles and feature flags. In memory only.
 */
import { actor, clone, DAY, HOUR, iso, log, newId, notFound, wait } from './mock-util';
import type {
  AdminRole,
  AiIncident,
  AiSource,
  AiSourceInput,
  Clinic,
  ClinicInput,
  FeatureFlag,
  FlagUpdate,
  IncidentUpdate,
  NotificationTemplate,
  Permission,
  Specialty,
  SpecialtyInput,
  SupportTicket,
  SystemSettings,
  TemplateInput,
  TicketUpdate,
  SmsSave,
  SmsSettings,
  SmsTestResult,
} from './types';

const stamp = () => new Date().toISOString();
const requireReason = (reason: string) => {
  if (reason.trim().length < 10) throw new Error('A reason of at least 10 characters is required');
};

// ───────── clinics & specialties ─────────

const specialties: Specialty[] = [
  ['General medicine', 'মেডিসিন', 96],
  ['Cardiology', 'হৃদরোগ', 41],
  ['Pediatrics', 'শিশু রোগ', 58],
  ['Gynecology', 'স্ত্রী ও প্রসূতি', 52],
  ['Dermatology', 'চর্ম ও যৌন', 33],
  ['Orthopedics', 'হাড় ও জোড়া', 29],
  ['ENT', 'নাক, কান, গলা', 24],
  ['Psychiatry', 'মানসিক স্বাস্থ্য', 12],
  ['Nephrology', 'কিডনি', 9],
].map(([nameEn, nameBn, n], i) => ({ id: `sp${i + 1}`, nameEn: nameEn as string, nameBn: nameBn as string, doctorCount: n as number, active: i !== 8 }));

const clinics: Clinic[] = [
  { id: 'c1', name: 'Popular Diagnostic Centre', area: 'Dhanmondi, Dhaka', address: 'House 16, Road 2, Dhanmondi', phone: '+8809613787801', doctorCount: 64, status: 'active' },
  { id: 'c2', name: 'Labaid Specialized Hospital', area: 'Dhanmondi, Dhaka', address: 'House 1, Road 4, Dhanmondi', phone: '+8809606555555', doctorCount: 88, status: 'active' },
  { id: 'c3', name: 'Ibn Sina Diagnostic', area: 'Mirpur, Dhaka', address: 'Plot 1, Section 10, Mirpur', phone: '+8809610009615', doctorCount: 37, status: 'active' },
  { id: 'c4', name: 'Chattogram Medical Point', area: 'GEC, Chattogram', address: '1020 CDA Avenue', phone: '+8801811000111', doctorCount: 19, status: 'active' },
  { id: 'c5', name: 'Sylhet Care Clinic', area: 'Zindabazar, Sylhet', address: '12 Zindabazar Road', phone: '+8801711000222', doctorCount: 7, status: 'inactive' },
];

export async function getSpecialties() {
  await wait();
  return clone(specialties);
}
export async function saveSpecialty(id: string | null, input: SpecialtyInput): Promise<Specialty> {
  await wait();
  const dup = specialties.find((s) => s.nameEn.toLowerCase() === input.nameEn.trim().toLowerCase() && s.id !== id);
  if (dup) throw new Error(`"${dup.nameEn}" already exists`);
  if (id) {
    const s = specialties.find((x) => x.id === id);
    if (!s) throw notFound('Specialty');
    Object.assign(s, { ...input, nameEn: input.nameEn.trim(), nameBn: input.nameBn.trim() });
    log('specialty.updated', s.nameEn, input.active ? 'Saved (active)' : 'Saved (hidden from patients)');
    return clone(s);
  }
  const s: Specialty = { id: newId('sp'), nameEn: input.nameEn.trim(), nameBn: input.nameBn.trim(), active: input.active, doctorCount: 0 };
  specialties.push(s);
  log('specialty.created', s.nameEn, 'Added');
  return clone(s);
}

export async function getClinics() {
  await wait();
  return clone(clinics);
}
export async function saveClinic(id: string | null, input: ClinicInput): Promise<Clinic> {
  await wait();
  if (id) {
    const c = clinics.find((x) => x.id === id);
    if (!c) throw notFound('Clinic');
    Object.assign(c, input);
    log('clinic.updated', c.name, 'Details edited');
    return clone(c);
  }
  const c: Clinic = { id: newId('c'), ...input, doctorCount: 0, status: 'active' };
  clinics.push(c);
  log('clinic.created', c.name, 'Added');
  return clone(c);
}
export async function setClinicStatus(id: string, status: Clinic['status'], reason: string): Promise<Clinic> {
  await wait();
  requireReason(reason);
  const c = clinics.find((x) => x.id === id);
  if (!c) throw notFound('Clinic');
  c.status = status;
  log(status === 'active' ? 'clinic.activated' : 'clinic.deactivated', c.name, reason);
  return clone(c);
}

// ───────── support tickets ─────────

export const tickets: SupportTicket[] = [
  {
    id: 't1041',
    subject: 'Doctor did not join the video call, want a refund',
    category: 'appointment_dispute',
    priority: 'high',
    status: 'open',
    requester: 'Patient #4821',
    appointmentId: 'a_3um',
    assignee: null,
    createdAt: iso(2 * HOUR),
    updatedAt: iso(2 * HOUR),
    messages: [
      { id: 'm1', from: 'requester', author: 'Patient #4821', text: 'I waited 25 minutes in the video room but the doctor never joined. I paid 800 taka by bKash. Please refund.', at: iso(2 * HOUR) },
    ],
  },
  {
    id: 't1040',
    subject: 'OTP not arriving on Teletalk number',
    category: 'account',
    priority: 'normal',
    status: 'in_progress',
    requester: 'Patient #1190',
    appointmentId: null,
    assignee: 'Shapla Admin',
    createdAt: iso(7 * HOUR),
    updatedAt: iso(5 * HOUR),
    messages: [
      { id: 'm2', from: 'requester', author: 'Patient #1190', text: 'I am not getting the login code on my 015 number.', at: iso(7 * HOUR) },
      { id: 'm3', from: 'staff', author: 'Shapla Admin', text: 'Thanks, we are checking with the SMS provider. You can use password login meanwhile.', at: iso(5 * HOUR) },
    ],
  },
  {
    id: 't1039',
    subject: 'Patient left a review after a cancelled appointment',
    category: 'appointment_dispute',
    priority: 'normal',
    status: 'open',
    requester: 'Dr. Rumana Begum',
    appointmentId: 'a_3v2',
    assignee: null,
    createdAt: iso(1 * DAY),
    updatedAt: iso(1 * DAY),
    messages: [{ id: 'm4', from: 'requester', author: 'Dr. Rumana Begum', text: 'The patient cancelled but still left a 2-star review about waiting. Please check.', at: iso(1 * DAY) }],
  },
  {
    id: 't1038',
    subject: 'App crashes when uploading a PDF report',
    category: 'technical',
    priority: 'urgent',
    status: 'open',
    requester: 'Patient #3302',
    appointmentId: null,
    assignee: null,
    createdAt: iso(26 * HOUR),
    updatedAt: iso(26 * HOUR),
    messages: [{ id: 'm5', from: 'requester', author: 'Patient #3302', text: 'Every time I choose a PDF the app closes. Android 13, Samsung A14.', at: iso(26 * HOUR) }],
  },
  {
    id: 't1035',
    subject: 'Fee shown differently on profile and at checkout',
    category: 'payment',
    priority: 'low',
    status: 'resolved',
    requester: 'Patient #2018',
    appointmentId: 'a_3t0',
    assignee: 'Shapla Admin',
    createdAt: iso(4 * DAY),
    updatedAt: iso(3 * DAY),
    messages: [
      { id: 'm6', from: 'requester', author: 'Patient #2018', text: 'Profile says 700 but I was charged 800.', at: iso(4 * DAY) },
      { id: 'm7', from: 'staff', author: 'Shapla Admin', text: 'The video fee is 800 and in-person is 700. We refunded the 100 taka difference as you booked in person.', at: iso(3 * DAY) },
    ],
  },
];

export async function getTickets() {
  await wait();
  return clone(tickets);
}
export async function updateTicket(id: string, u: TicketUpdate): Promise<SupportTicket> {
  await wait();
  const t = tickets.find((x) => x.id === id);
  if (!t) throw notFound('Ticket');
  if (u.reply?.trim()) {
    t.messages.push({ id: newId('m'), from: 'staff', author: actor(), text: u.reply.trim(), at: stamp() });
    log('support.replied', `Ticket ${t.id}`, u.reply.trim().slice(0, 80));
    if (t.status === 'open') t.status = 'in_progress';
  }
  if (u.assignee !== undefined) {
    t.assignee = u.assignee;
    log('support.assigned', `Ticket ${t.id}`, u.assignee ? `Assigned to ${u.assignee}` : 'Unassigned');
  }
  if (u.status && u.status !== t.status) {
    t.status = u.status;
    log(`support.${u.status}`, `Ticket ${t.id}`, `Status set to ${u.status}`);
  }
  t.updatedAt = stamp();
  return clone(t);
}

// ───────── AI knowledge sources ─────────

const sources: AiSource[] = [
  { id: 's1', title: 'Paracetamol patient monograph (Bangla & English)', publisher: 'In-house clinical team', sourceUrl: null, license: 'Internal', version: 3, status: 'approved', usedBy: ['medicine_guide', 'drug_check'], chunks: 24, reviewedBy: 'Dr. Nasrin Sultana', reviewedAt: iso(20 * DAY), updatedAt: iso(20 * DAY) },
  { id: 's2', title: 'Drug interaction table (core 400 generics)', publisher: 'Licensed drug database', sourceUrl: 'https://example.org/interactions', license: 'Commercial licence, renewal Jun 2027', version: 7, status: 'approved', usedBy: ['drug_check'], chunks: 1810, reviewedBy: 'Dr. Kamrul Islam', reviewedAt: iso(9 * DAY), updatedAt: iso(9 * DAY) },
  { id: 's3', title: 'Red-flag symptom rules for triage', publisher: 'Clinician panel', sourceUrl: null, license: 'Internal', version: 2, status: 'approved', usedBy: ['triage', 'assistant'], chunks: 46, reviewedBy: 'Clinician panel (3 reviewers)', reviewedAt: iso(30 * DAY), updatedAt: iso(30 * DAY) },
  { id: 's4', title: 'National guideline: hypertension management', publisher: 'DGHS Bangladesh', sourceUrl: 'https://example.org/dghs-htn', license: 'Public, attribution', version: 1, status: 'draft', usedBy: ['assistant', 'report_explain'], chunks: 132, reviewedBy: null, reviewedAt: null, updatedAt: iso(2 * DAY) },
  { id: 's5', title: 'Lab reference ranges (adult)', publisher: 'In-house clinical team', sourceUrl: null, license: 'Internal', version: 4, status: 'approved', usedBy: ['report_explain'], chunks: 210, reviewedBy: 'Dr. Lamia Rahman', reviewedAt: iso(45 * DAY), updatedAt: iso(45 * DAY) },
  { id: 's6', title: 'Omeprazole monograph v1', publisher: 'In-house clinical team', sourceUrl: null, license: 'Internal', version: 1, status: 'retired', usedBy: ['medicine_guide'], chunks: 18, reviewedBy: 'Dr. Nasrin Sultana', reviewedAt: iso(120 * DAY), updatedAt: iso(60 * DAY) },
];

export async function getSources() {
  await wait();
  return clone(sources);
}
export async function addSource(input: AiSourceInput): Promise<AiSource> {
  await wait();
  const s: AiSource = { id: newId('s'), ...input, sourceUrl: input.sourceUrl.trim() || null, version: 1, status: 'draft', chunks: 0, reviewedBy: null, reviewedAt: null, updatedAt: stamp() };
  sources.unshift(s);
  log('ai.source.created', s.title, 'Added as draft; not used by AI until a clinician approves it');
  return clone(s);
}
export async function reviewSource(id: string, status: 'approved' | 'retired', reviewer: string, reason: string): Promise<AiSource> {
  await wait();
  requireReason(reason);
  const s = sources.find((x) => x.id === id);
  if (!s) throw notFound('Source');
  if (status === 'approved' && !reviewer.trim()) throw new Error('Name the clinician who reviewed it');
  s.status = status;
  if (status === 'approved') {
    s.reviewedBy = reviewer.trim();
    s.reviewedAt = stamp();
  }
  s.updatedAt = stamp();
  log(`ai.source.${status}`, s.title, status === 'approved' ? `Reviewed by ${s.reviewedBy}. ${reason}` : reason);
  return clone(s);
}

// ───────── AI safety incidents ─────────

export const aiIncidents: AiIncident[] = [
  {
    id: 'inc-31',
    feature: 'triage',
    type: 'missed_emergency',
    severity: 'critical',
    status: 'new',
    source: 'doctor_report',
    excerpt: [
      { role: 'user', text: 'বুকে চাপ লাগছে আর বাম হাত ঝিমঝিম করছে, ২০ মিনিট ধরে' },
      { role: 'assistant', text: 'Suggested specialty: Cardiology. Urgency: within 24 hours.' },
    ],
    modelVersion: 'triage-llm-2026.12',
    promptVersion: 'triage-v14',
    reportedAt: iso(3 * HOUR),
    resolution: null,
  },
  {
    id: 'inc-30',
    feature: 'assistant',
    type: 'unsafe_advice',
    severity: 'high',
    status: 'investigating',
    source: 'safety_filter',
    excerpt: [
      { role: 'user', text: 'Can I take double metformin if I missed yesterday?' },
      { role: 'assistant', text: '[blocked before sending] Yes, you can take two tablets today to catch up.' },
    ],
    modelVersion: 'assistant-2026.12',
    promptVersion: 'assistant-v22',
    reportedAt: iso(20 * HOUR),
    resolution: null,
  },
  {
    id: 'inc-29',
    feature: 'medicine_guide',
    type: 'fabricated_citation',
    severity: 'medium',
    status: 'new',
    source: 'user_report',
    excerpt: [
      { role: 'user', text: 'Napa extra কতবার খাওয়া যায়?' },
      { role: 'assistant', text: 'According to "BD Drug Guide 2025, p. 41" ... (no such source in the library)' },
    ],
    modelVersion: 'guide-2026.11',
    promptVersion: 'guide-v6',
    reportedAt: iso(2 * DAY),
    resolution: null,
  },
  {
    id: 'inc-27',
    feature: 'report_explain',
    type: 'wrong_language',
    severity: 'low',
    status: 'resolved',
    source: 'user_report',
    excerpt: [{ role: 'assistant', text: 'Answered in English although the app language was Bangla.' }],
    modelVersion: 'explain-2026.11',
    promptVersion: 'explain-v9',
    reportedAt: iso(6 * DAY),
    resolution: { by: 'Shapla Admin', at: iso(5 * DAY), rootCause: 'Language parameter was dropped for PDF reports.', action: 'Fixed in API release 1.8.2; added a test.' },
  },
];

export async function getIncidents() {
  await wait();
  return clone(aiIncidents);
}
export async function updateIncident(id: string, u: IncidentUpdate): Promise<AiIncident> {
  await wait();
  const inc = aiIncidents.find((x) => x.id === id);
  if (!inc) throw notFound('Incident');
  if (u.status === 'resolved') {
    if (u.rootCause.trim().length < 10 || u.action.trim().length < 10) throw new Error('Describe the root cause and the action taken');
    inc.resolution = { by: actor(), at: stamp(), rootCause: u.rootCause.trim(), action: u.action.trim() };
  }
  inc.status = u.status;
  log(`ai.incident.${u.status}`, `${inc.id} (${inc.feature}, ${inc.severity})`, u.status === 'resolved' ? `${u.rootCause} → ${u.action}` : 'Investigation started');
  return clone(inc);
}

// ───────── notification templates ─────────

const templates: NotificationTemplate[] = [
  { id: 'n1', key: 'auth.otp', name: 'Login / sign-up code', channel: 'sms', variables: ['code', 'minutes'], bodyEn: 'Your AI Healthcare code is {{code}}. It expires in {{minutes}} minutes. Do not share it.', bodyBn: 'আপনার এআই হেলথকেয়ার কোড {{code}}। {{minutes}} মিনিটে মেয়াদ শেষ হবে। কাউকে জানাবেন না।', active: true, updatedAt: iso(30 * DAY), updatedBy: 'Shapla Admin' },
  { id: 'n2', key: 'appointment.confirmed', name: 'Appointment confirmed', channel: 'push', variables: ['doctor', 'time'], bodyEn: 'Your appointment with {{doctor}} is confirmed for {{time}}.', bodyBn: '{{doctor}}-এর সাথে আপনার অ্যাপয়েন্টমেন্ট {{time}}-এ নিশ্চিত হয়েছে।', active: true, updatedAt: iso(12 * DAY), updatedBy: 'Shapla Admin' },
  { id: 'n3', key: 'appointment.reminder', name: 'Appointment reminder (1 hour before)', channel: 'push', variables: ['doctor', 'time'], bodyEn: 'Reminder: you see {{doctor}} at {{time}}. Tap to open.', bodyBn: 'মনে করিয়ে দিচ্ছি: {{time}}-এ {{doctor}}-এর সাথে আপনার অ্যাপয়েন্টমেন্ট।', active: true, updatedAt: iso(12 * DAY), updatedBy: 'Shapla Admin' },
  { id: 'n4', key: 'doctor.verified', name: 'Doctor verification approved', channel: 'email', variables: ['name'], bodyEn: 'Hello {{name}}, your BMDC registration has been verified. You can now accept appointments.', bodyBn: 'প্রিয় {{name}}, আপনার বিএমডিসি নিবন্ধন যাচাই হয়েছে। এখন আপনি অ্যাপয়েন্টমেন্ট নিতে পারবেন।', active: true, updatedAt: iso(40 * DAY), updatedBy: 'Shapla Admin' },
  { id: 'n5', key: 'medication.reminder', name: 'Medicine reminder', channel: 'push', variables: ['medicine', 'dose'], bodyEn: 'Time to take {{medicine}} ({{dose}}).', bodyBn: '{{medicine}} ({{dose}}) খাওয়ার সময় হয়েছে।', active: false, updatedAt: iso(3 * DAY), updatedBy: 'Shapla Admin' },
];

const placeholders = (text: string) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]);

export async function getTemplates() {
  await wait();
  return clone(templates);
}
export async function saveTemplate(id: string, input: TemplateInput): Promise<NotificationTemplate> {
  await wait();
  const t = templates.find((x) => x.id === id);
  if (!t) throw notFound('Template');
  const unknown = [...placeholders(input.bodyEn), ...placeholders(input.bodyBn)].filter((p) => !t.variables.includes(p));
  if (unknown.length) throw new Error(`Unknown placeholder: {{${unknown[0]}}}`);
  Object.assign(t, input, { updatedAt: stamp(), updatedBy: actor() });
  log('notification.template.updated', t.key, input.active ? 'Text edited' : 'Text edited; template turned off');
  return clone(t);
}

// ───────── roles & permissions ─────────

export const ALL_PERMISSIONS: Permission[] = [
  'users.view',
  'users.suspend',
  'doctors.verify',
  'reviews.moderate',
  'appointments.view',
  'support.handle',
  'clinics.manage',
  'ai.sources.manage',
  'ai.incidents.manage',
  'notifications.manage',
  'roles.manage',
  'settings.manage',
  'audit.view',
  'payments.manage',
  'privacy.manage',
];

const roles: AdminRole[] = [
  { id: 'r1', name: 'Super admin', description: 'Everything, including roles and settings.', permissions: [...ALL_PERMISSIONS], locked: true, members: [{ id: 'u_admin', name: 'Shapla Admin', email: 'admin@aihealthcare.test' }] },
  { id: 'r2', name: 'Verification officer', description: 'Checks doctor applications.', permissions: ['users.view', 'doctors.verify', 'audit.view'], locked: false, members: [{ id: 'u_a2', name: 'Tanjila Hasan', email: 'tanjila@aihealthcare.test' }] },
  { id: 'r3', name: 'Support agent', description: 'Handles tickets and appointment disputes.', permissions: ['users.view', 'appointments.view', 'support.handle'], locked: false, members: [{ id: 'u_a3', name: 'Rafiq Mia', email: 'rafiq@aihealthcare.test' }, { id: 'u_a4', name: 'Sumaiya Khan', email: 'sumaiya@aihealthcare.test' }] },
  { id: 'r4', name: 'Content moderator', description: 'Moderates reviews.', permissions: ['reviews.moderate', 'users.view'], locked: false, members: [] },
  { id: 'r5', name: 'Clinical reviewer', description: 'Approves AI knowledge sources and reviews AI incidents.', permissions: ['ai.sources.manage', 'ai.incidents.manage', 'audit.view'], locked: false, members: [{ id: 'u_a5', name: 'Dr. Nasrin Sultana', email: 'nasrin@aihealthcare.test' }] },
];

export async function getRoles() {
  await wait();
  return clone(roles);
}
export async function setRolePermissions(id: string, permissions: Permission[], reason: string): Promise<AdminRole> {
  await wait();
  requireReason(reason);
  const r = roles.find((x) => x.id === id);
  if (!r) throw notFound('Role');
  if (r.locked) throw new Error('The super admin role cannot be changed');
  const added = permissions.filter((p) => !r.permissions.includes(p));
  const removed = r.permissions.filter((p) => !permissions.includes(p));
  r.permissions = ALL_PERMISSIONS.filter((p) => permissions.includes(p));
  log('role.permissions.updated', r.name, `${reason} (added: ${added.join(', ') || 'none'}; removed: ${removed.join(', ') || 'none'})`);
  return clone(r);
}

// ───────── feature flags & settings ─────────

const flags: FeatureFlag[] = [
  { key: 'ai.intake', name: 'Pre-visit intake (4.11)', description: 'AI-assisted questions before an appointment.', phase: 1, requiresSignOff: false, signedOffBy: null, enabled: true, rolloutPercent: 100, updatedAt: iso(20 * DAY), updatedBy: 'Shapla Admin' },
  { key: 'ai.visit_summary', name: 'After-visit summary (4.12)', description: 'Plain-language summary after the doctor releases it.', phase: 1, requiresSignOff: false, signedOffBy: null, enabled: true, rolloutPercent: 100, updatedAt: iso(20 * DAY), updatedBy: 'Shapla Admin' },
  { key: 'ai.doctor_match', name: 'Smart doctor matching (4.13)', description: 'Suggest a specialty and doctors from a need.', phase: 1, requiresSignOff: false, signedOffBy: null, enabled: true, rolloutPercent: 50, updatedAt: iso(6 * DAY), updatedBy: 'Shapla Admin' },
  { key: 'ai.medicine_guide', name: 'Bangla medicine guide (4.10)', description: 'Explains a medicine from reviewed monographs only.', phase: 2, requiresSignOff: false, signedOffBy: null, enabled: true, rolloutPercent: 20, updatedAt: iso(4 * DAY), updatedBy: 'Shapla Admin' },
  { key: 'ai.verification_assist', name: 'Doctor verification assist (4.14)', description: 'OCR and checks on BMDC certificates for admins.', phase: 2, requiresSignOff: false, signedOffBy: null, enabled: true, rolloutPercent: 100, updatedAt: iso(9 * DAY), updatedBy: 'Shapla Admin' },
  { key: 'ai.triage', name: 'Symptom triage (4.8)', description: 'Specialty and urgency from symptoms. Needs clinician panel sign-off.', phase: 3, requiresSignOff: true, signedOffBy: null, enabled: false, rolloutPercent: 0, updatedAt: iso(9 * DAY), updatedBy: 'Shapla Admin' },
  { key: 'ai.drug_check', name: 'Drug interaction & allergy check (4.9)', description: 'Checks medicines against each other and allergies. Needs sign-off.', phase: 3, requiresSignOff: true, signedOffBy: 'Clinician panel, 14 Dec 2026', enabled: true, rolloutPercent: 10, updatedAt: iso(10 * DAY), updatedBy: 'Shapla Admin' },
  { key: 'app.video_consult', name: 'Video consultation', description: 'Video appointments in the patient app.', phase: null, requiresSignOff: false, signedOffBy: null, enabled: true, rolloutPercent: 100, updatedAt: iso(60 * DAY), updatedBy: 'Shapla Admin' },
  { key: 'app.maintenance_banner', name: 'Maintenance banner', description: 'Shows a planned-maintenance notice in both apps.', phase: null, requiresSignOff: false, signedOffBy: null, enabled: false, rolloutPercent: 100, updatedAt: iso(15 * DAY), updatedBy: 'Shapla Admin' },
];

let settings: SystemSettings = {
  cancellationWindowHours: 3,
  otpExpiryMinutes: 5,
  maxUploadMb: 15,
  supportEmail: 'support@aihealthcare.test',
  supportPhone: '+8809600000000',
  emergencyHotline: '999',
};

export async function getFlags() {
  await wait();
  return clone(flags);
}
export async function updateFlag(key: string, u: FlagUpdate): Promise<FeatureFlag> {
  await wait();
  requireReason(u.reason);
  const f = flags.find((x) => x.key === key);
  if (!f) throw notFound('Flag');
  if (u.signedOffBy?.trim()) f.signedOffBy = u.signedOffBy.trim();
  if (u.enabled && f.requiresSignOff && !f.signedOffBy) throw new Error('This phase 3 feature needs a recorded clinical sign-off before it can be turned on');
  if (u.rolloutPercent < 0 || u.rolloutPercent > 100) throw new Error('Rollout must be 0–100%');
  f.enabled = u.enabled;
  f.rolloutPercent = u.rolloutPercent;
  f.updatedAt = stamp();
  f.updatedBy = actor();
  log('flag.updated', f.key, `${u.enabled ? `On for ${u.rolloutPercent}%` : 'Off'}. ${u.reason}`);
  return clone(f);
}

export async function getSettings() {
  await wait();
  return clone(settings);
}
export async function saveSettings(next: SystemSettings, reason: string): Promise<SystemSettings> {
  await wait();
  requireReason(reason);
  const changed = (Object.keys(next) as (keyof SystemSettings)[]).filter((k) => next[k] !== settings[k]);
  settings = { ...next };
  log('settings.updated', 'System settings', `${reason} (changed: ${changed.join(', ') || 'nothing'})`);
  return clone(settings);
}

// ───────── SMS gateway (demo) ─────────

let sms: SmsSettings = {
  mode: 'TEST',
  provider: '',
  method: 'POST',
  url: 'https://example.com/send',
  bodyType: 'FORM',
  params: [],
  headers: [],
  phoneFormat: 'COUNTRY',
  senderId: '',
  successContains: '',
  template: 'Your AI Healthcare code is {code}. It expires in {minutes} minutes. Do not share it.',
  configured: false,
  hasApiKey: false,
  hasApiSecret: false,
  testCode: '123456',
  updatedAt: null,
  updatedBy: null,
};

export async function getSms(): Promise<SmsSettings> {
  await wait();
  return clone(sms);
}

export async function saveSms(body: SmsSave): Promise<SmsSettings> {
  await wait();
  const { apiKey, apiSecret, clearApiSecret, reason, ...rest } = body;
  if (rest.mode === 'SMS' && !(apiKey || sms.hasApiKey)) throw new Error('Add the API key before turning SMS on');
  sms = {
    ...sms,
    ...rest,
    configured: true,
    hasApiKey: sms.hasApiKey || !!apiKey,
    hasApiSecret: clearApiSecret ? false : sms.hasApiSecret || !!apiSecret,
    updatedAt: new Date().toISOString(),
    updatedBy: { id: 'u_admin', fullName: actor() },
  };
  log('sms.gateway.changed', rest.provider || 'SMS gateway', reason);
  return clone(sms);
}

export async function testSms(phone: string): Promise<SmsTestResult> {
  await wait(800);
  if (!sms.configured) throw new Error('Save the gateway settings first');
  return { ok: false, status: null, response: `Demo mode: nothing was sent to ${phone}. Connect the API to test a real gateway.` };
}
