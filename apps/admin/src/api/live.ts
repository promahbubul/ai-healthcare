/**
 * The real API, mapped to the shapes the dashboard pages use (./types).
 * Admin screens never get clinical content; patients are shown by a short label.
 */
import { request, requestAll } from './client';
import type {
  AdminAppointment,
  AdminRole,
  AiFeature,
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
  StaffRole,
  SupportTicket,
  SystemSettings,
  TemplateInput,
  TicketCategory,
  TicketPriority,
  TicketUpdate,
  AdminUser,
  AppointmentStatus,
  AuditLog,
  CheckResult,
  DocumentKind,
  DoctorVerification,
  ModeratedReview,
  ModerateReview,
  ReviewFlagKind,
  ReviewStatus,
  SetUserStatus,
  SmsSave,
  SmsSettings,
  SmsTestResult,
  VerifyDecision,
} from './types';

const enc = encodeURIComponent;
/** a stable short label instead of the patient's name */
export const patientLabel = (id: string) => `Patient #${id.replace(/-/g, '').slice(0, 6).toUpperCase()}`;

// ───────── users ─────────

type ApiUser = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
  lastLoginAt: string | null;
  createdAt: string;
  roles: ('PATIENT' | 'DOCTOR' | 'ADMIN' | 'SUPPORT')[];
};

const userFromApi = (u: ApiUser): AdminUser => ({
  id: u.id,
  name: u.fullName,
  phone: u.phone ?? '',
  email: u.email,
  role: u.roles.includes('ADMIN') || u.roles.includes('SUPPORT') ? 'admin' : u.roles.includes('DOCTOR') ? 'doctor' : 'patient',
  status: u.status === 'ACTIVE' ? 'active' : u.status === 'PENDING_VERIFICATION' ? 'pending' : 'suspended',
  createdAt: u.createdAt,
  lastActiveAt: u.lastLoginAt,
});

export const users = async (): Promise<AdminUser[]> => (await requestAll<ApiUser>('/admin/users', {}, 1000)).map(userFromApi);

export async function setUserStatus(id: string, body: SetUserStatus): Promise<AdminUser> {
  await request('patch', `/admin/users/${enc(id)}/status`, { status: body.status === 'active' ? 'ACTIVE' : 'SUSPENDED', reason: body.reason });
  return userFromApi(await request<ApiUser>('get', `/admin/users/${enc(id)}`));
}

// ───────── doctor verification ─────────

type ApiKind = 'BMDC_CERTIFICATE' | 'NID_FRONT' | 'NID_BACK' | 'SPECIALIST_DEGREE';
type FieldCheck = 'MATCH' | 'LIKELY_MATCH' | 'PARTIAL' | 'MISMATCH' | 'NOT_FOUND' | 'CANNOT_COMPARE';

type ApiVerification = {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedAt: string | null;
  reviewNotes: string | null;
  extraction: {
    read: { holderName: string; registrationNumber: string; qualifications: string; validUntil: string; notes: string };
    checks: { registrationNumber: FieldCheck; name: FieldCheck };
    concerns: string[];
  } | null;
  extractionModel: string | null;
  reviewer: { id: string; fullName: string } | null;
  isSpecialist: boolean;
  specialistDegree: string | null;
  doctor: {
    id: string;
    registrationNumber: string | null;
    user: { id: string; fullName: string; phone: string | null; email: string | null };
    specialties: { specialty: { id: string; name: string } }[];
  };
  source: 'ADMIN' | 'APP';
  addedBy: { id: string; fullName: string | null } | null;
  documents: { kind: ApiKind; label: string; required: boolean; status: string | null }[];
};

const toKind = (k: ApiKind) => k.toLowerCase() as DocumentKind;
const toPath = (k: DocumentKind) => k.replace(/_/g, '-');

const checkResult = (c: FieldCheck): CheckResult =>
  c === 'MATCH' || c === 'LIKELY_MATCH' ? 'match' : c === 'MISMATCH' || c === 'PARTIAL' ? 'mismatch' : 'unavailable';

const checkNote: Record<FieldCheck, string> = {
  MATCH: 'Matches the application',
  LIKELY_MATCH: 'Matches apart from formatting',
  PARTIAL: 'Only partly matches',
  MISMATCH: 'Different from the application',
  NOT_FOUND: 'Not found on the document',
  CANNOT_COMPARE: 'Nothing to compare with',
};

const CONCERN_NOTE: Record<string, string> = {
  NOT_A_REGISTRATION_DOCUMENT: 'This does not look like a BMDC registration certificate',
  UNREADABLE: 'The document could not be read',
  PARTLY_READABLE: 'Only part of the document could be read',
  POSSIBLE_TAMPERING: 'The document may have been edited',
};

function verificationFromApi(v: ApiVerification): DoctorVerification {
  const x = v.extraction;
  return {
    id: v.id,
    doctorId: v.doctor.id,
    doctorName: v.doctor.user.fullName,
    phone: v.doctor.user.phone ?? '',
    specialty: v.doctor.specialties.map((s) => s.specialty.name).join(', ') || '—',
    submitted: {
      name: v.doctor.user.fullName,
      bmdcNumber: v.doctor.registrationNumber ?? '',
      qualification: v.isSpecialist && v.specialistDegree ? `MBBS, ${v.specialistDegree}` : 'MBBS',
    },
    // only the uploaded papers; each opens from a short-lived link (paperUrl)
    documents: v.documents
      .filter((d) => d.status === 'AVAILABLE')
      .map((d) => ({ id: `${v.id}:${d.kind}`, name: d.label, kind: toKind(d.kind), url: null })),
    isSpecialist: v.isSpecialist,
    specialistDegree: v.specialistDegree,
    source: v.source === 'ADMIN' ? 'admin' : 'app',
    addedBy: v.addedBy?.fullName ?? (v.addedBy ? 'an admin' : null),
    submittedAt: v.createdAt,
    status: v.status === 'APPROVED' ? 'approved' : v.status === 'REJECTED' ? 'rejected' : 'pending',
    ai: x
      ? {
          extracted: {
            name: x.read.holderName || null,
            bmdcNumber: x.read.registrationNumber || null,
            qualification: x.read.qualifications || null,
            registrationExpiry: x.read.validUntil || null,
          },
          checks: [
            { field: 'name', result: checkResult(x.checks.name), note: checkNote[x.checks.name] },
            { field: 'bmdc_number', result: checkResult(x.checks.registrationNumber), note: checkNote[x.checks.registrationNumber] },
            ...x.concerns
              .filter((c) => CONCERN_NOTE[c])
              .map((c) => ({ field: 'registry' as const, result: 'mismatch' as const, note: CONCERN_NOTE[c]! })),
            ...(x.read.notes ? [{ field: 'registry' as const, result: 'unavailable' as const, note: x.read.notes }] : []),
          ],
          modelVersion: v.extractionModel ?? '',
        }
      : null,
    review: v.reviewedAt ? { reviewer: v.reviewer?.fullName ?? 'An admin', at: v.reviewedAt, reason: v.reviewNotes ?? '' } : null,
  };
}

/** one row per doctor: their latest application */
export async function verifications(): Promise<DoctorVerification[]> {
  const rows = await requestAll<ApiVerification>('/admin/doctors/verifications', {}, 500);
  const latest = new Map<string, ApiVerification>();
  for (const r of rows) {
    const seen = latest.get(r.doctor.id);
    if (!seen || seen.createdAt < r.createdAt) latest.set(r.doctor.id, r);
  }
  return [...latest.values()].map(verificationFromApi);
}

async function verificationOf(doctorId: string): Promise<DoctorVerification> {
  const v = (await verifications()).find((x) => x.doctorId === doctorId);
  if (!v) throw new Error('The application was not found');
  return v;
}

export async function verifyDoctor(id: string, body: VerifyDecision): Promise<DoctorVerification> {
  const v = (await verifications()).find((x) => x.id === id);
  if (!v) throw new Error('The application was not found');
  await request('post', `/admin/doctors/${enc(v.doctorId)}/verify`, {
    decision: body.decision === 'approved' ? 'APPROVE' : 'REJECT',
    ...(body.reason.trim() ? { notes: body.reason.trim() } : {}),
  });
  return verificationOf(v.doctorId);
}

/** a short-lived link to one uploaded paper (each opening is logged) */
export const paperUrl = async (doctorId: string, kind: DocumentKind): Promise<string> =>
  (await request<{ url: string }>('get', `/admin/doctors/${enc(doctorId)}/documents/${toPath(kind)}`)).url;

/** AI reads the BMDC certificate and compares it with the application (advice only) */
export async function checkCredential(doctorId: string): Promise<DoctorVerification> {
  await request('post', `/admin/doctors/${enc(doctorId)}/credential-check`);
  return verificationOf(doctorId);
}

// ───────── reviews ─────────

type ApiReview = {
  id: string;
  rating: number;
  comment: string | null;
  status: 'PENDING_MODERATION' | 'PUBLISHED' | 'HIDDEN' | 'REMOVED';
  flags: { code: string; source: 'RULE' | 'AI'; detail?: string }[];
  moderatedAt: string | null;
  moderationNotes: string | null;
  createdAt: string;
  doctor: { id: string; fullName: string };
  reviewer: { ref: string; accountAgeDays: number; reviewCount: number };
};

const FLAG_KIND: Record<string, ReviewFlagKind> = {
  DUPLICATE_TEXT: 'duplicate_text',
  REVIEW_BURST: 'burst',
  NEW_ACCOUNT: 'new_account',
  ABUSIVE: 'abusive',
  IDENTIFIES_SOMEONE: 'personal_data',
  CONTACT_OR_LINK: 'contact_or_link',
  SPAM: 'spam',
  LIKELY_FAKE: 'likely_fake',
  OFF_TOPIC: 'off_topic',
  SENSITIVE_HEALTH_DETAILS: 'sensitive_health',
  RATING_TEXT_MISMATCH: 'rating_mismatch',
  AI_NOT_CHECKED: 'ai_not_checked',
};

const reviewStatus = (s: ApiReview['status']): ReviewStatus =>
  s === 'PENDING_MODERATION' ? 'flagged' : s === 'PUBLISHED' ? 'published' : 'hidden';

const reviewFromApi = (r: ApiReview): ModeratedReview => ({
  id: r.id,
  doctorName: r.doctor.fullName,
  patientLabel: `${patientLabel(r.reviewer.ref)} · account ${r.reviewer.accountAgeDays} days old · ${r.reviewer.reviewCount} review${r.reviewer.reviewCount === 1 ? '' : 's'}`,
  rating: Math.min(5, Math.max(1, r.rating)) as ModeratedReview['rating'],
  text: r.comment ?? '',
  createdAt: r.createdAt,
  // a review can only be written after a completed visit
  verifiedAppointment: true,
  status: reviewStatus(r.status),
  flags: r.flags.map((f) => ({
    kind: FLAG_KIND[f.code] ?? 'ai_not_checked',
    source: f.source === 'AI' ? 'ai' : 'rule',
    detail: f.detail ?? '',
  })),
  moderation: r.moderatedAt ? { moderator: 'Staff', at: r.moderatedAt, reason: r.moderationNotes ?? '' } : null,
});

export const reviews = async (): Promise<ModeratedReview[]> => (await requestAll<ApiReview>('/admin/reviews', {}, 500)).map(reviewFromApi);

export async function moderateReview(id: string, body: ModerateReview): Promise<ModeratedReview> {
  await request('post', `/admin/reviews/${enc(id)}/moderate`, {
    action: body.status === 'published' ? 'PUBLISH' : 'HIDE',
    ...(body.reason.trim() ? { notes: body.reason.trim() } : {}),
  });
  const found = (await reviews()).find((r) => r.id === id);
  if (!found) throw new Error('The review was not found');
  return found;
}

// ───────── appointments ─────────

type ApiAppointment = {
  id: string;
  type: 'IN_PERSON' | 'ONLINE';
  status: string;
  startsAt: string;
  feeAmount: string | number;
  doctor: { id: string; user: { fullName: string }; specialties?: { specialty: { name: string } }[] };
  patient: { id: string };
};

const appointmentStatus = (s: string): AppointmentStatus =>
  s === 'COMPLETED' ? 'completed' : s === 'CANCELLED' ? 'cancelled' : s === 'NO_SHOW' ? 'no_show' : 'booked';

export const appointments = async (): Promise<AdminAppointment[]> =>
  (await requestAll<ApiAppointment>('/admin/appointments', {}, 1000)).map((a) => ({
    id: a.id,
    patientLabel: patientLabel(a.patient.id),
    doctorName: a.doctor.user.fullName,
    specialty: a.doctor.specialties?.[0]?.specialty.name ?? '—',
    startsAt: a.startsAt,
    type: a.type === 'ONLINE' ? 'video' : 'in_person',
    status: appointmentStatus(a.status),
    fee: Number(a.feeAmount),
  }));

// ───────── audit log ─────────

type ApiAudit = {
  id: string;
  actorId: string | null;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  reason: string | null;
  metadata: unknown;
  createdAt: string;
  actor?: { fullName: string } | null;
};

export const auditLogs = async (): Promise<AuditLog[]> =>
  (await requestAll<ApiAudit>('/admin/audit-logs', {}, 500)).map((a) => ({
    id: a.id,
    at: a.createdAt,
    actor: a.actor?.fullName ?? (a.actorId ? 'Deleted user' : 'System'),
    action: a.action.toLowerCase().replace(/_/g, '.'),
    target: a.resourceType ? `${a.resourceType.replace(/_/g, ' ')}${a.resourceId ? ` ${a.resourceId.slice(0, 8)}` : ''}` : '—',
    detail: a.reason ?? '',
    // the server keeps only a hash of the address
    ip: '—',
  }));

// ───────── specialties & clinics ─────────

type ApiSpecialty = { id: string; name: string; nameBn: string | null; isActive: boolean; doctorCount?: number };

const specialtyFromApi = (s: ApiSpecialty): Specialty => ({
  id: s.id,
  nameEn: s.name,
  nameBn: s.nameBn ?? '',
  doctorCount: s.doctorCount ?? 0,
  active: s.isActive,
});

export const specialties = async (): Promise<Specialty[]> => (await request<ApiSpecialty[]>('get', '/admin/specialties')).map(specialtyFromApi);

export async function saveSpecialty(id: string | null, body: SpecialtyInput): Promise<Specialty> {
  const payload = { name: body.nameEn.trim(), nameBn: body.nameBn.trim() || (id ? null : undefined), isActive: body.active };
  const saved = id
    ? await request<ApiSpecialty>('patch', `/admin/specialties/${enc(id)}`, payload)
    : await request<ApiSpecialty>('post', '/admin/specialties', payload);
  return (await specialties()).find((s) => s.id === saved.id) ?? specialtyFromApi(saved);
}

type ApiClinic = {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  doctorCount?: number;
};

const clinicFromApi = (c: ApiClinic): Clinic => ({
  id: c.id,
  name: c.name,
  area: c.city ?? '',
  address: c.address ?? '',
  phone: c.phone ?? '',
  doctorCount: c.doctorCount ?? 0,
  status: c.status === 'ACTIVE' ? 'active' : 'inactive',
});

export const clinics = async (): Promise<Clinic[]> => (await requestAll<ApiClinic>('/admin/clinics', {}, 1000)).map(clinicFromApi);

async function clinicOf(id: string): Promise<Clinic> {
  const c = (await clinics()).find((x) => x.id === id);
  if (!c) throw new Error('The clinic was not found');
  return c;
}

export async function saveClinic(id: string | null, body: ClinicInput): Promise<Clinic> {
  const blank = (v: string) => (v.trim() ? v.trim() : id ? null : undefined);
  const payload = { name: body.name.trim(), city: blank(body.area), address: blank(body.address), phone: blank(body.phone) };
  const saved = id
    ? await request<ApiClinic>('patch', `/admin/clinics/${enc(id)}`, payload)
    : await request<ApiClinic>('post', '/admin/clinics', payload);
  return clinicOf(saved.id);
}

/** the reason is asked for in the dashboard; the server logs the change itself */
export async function setClinicStatus(id: string, status: Clinic['status']): Promise<Clinic> {
  await request('patch', `/admin/clinics/${enc(id)}`, { status: status === 'active' ? 'ACTIVE' : 'INACTIVE' });
  return clinicOf(id);
}

// ───────── AI knowledge sources ─────────

type ApiSource = {
  id: string;
  title: string;
  publisher: string | null;
  sourceUrl: string | null;
  license: string | null;
  version: string | null;
  status: 'DRAFT' | 'APPROVED' | 'RETIRED';
  clinicalReviewer: string | null;
  reviewedAt: string | null;
  chunkCount: number;
  updatedAt: string;
};

const sourceFromApi = (s: ApiSource): AiSource => ({
  id: s.id,
  title: s.title,
  publisher: s.publisher ?? '',
  sourceUrl: s.sourceUrl,
  license: s.license ?? '',
  version: Number.parseInt(s.version ?? '1', 10) || 1,
  status: s.status.toLowerCase() as AiSource['status'],
  // every approved source feeds the assistant's search
  usedBy: ['assistant'],
  chunks: s.chunkCount,
  reviewedBy: s.clinicalReviewer,
  reviewedAt: s.reviewedAt,
  updatedAt: s.updatedAt,
});

export const sources = async (): Promise<AiSource[]> => (await requestAll<ApiSource>('/admin/ai/sources', {}, 500)).map(sourceFromApi);

export async function addSource(body: AiSourceInput): Promise<AiSource> {
  const s = await request<ApiSource>('post', '/admin/ai/sources', {
    title: body.title.trim(),
    ...(body.publisher.trim() ? { publisher: body.publisher.trim() } : {}),
    ...(body.sourceUrl.trim() ? { sourceUrl: body.sourceUrl.trim() } : {}),
    ...(body.license.trim() ? { license: body.license.trim() } : {}),
    content: (body.content ?? '').trim(),
  });
  return sourceFromApi(s);
}

export async function reviewSource(id: string, status: 'approved' | 'retired', reviewer: string, reason: string): Promise<AiSource> {
  const s =
    status === 'approved'
      ? await request<ApiSource>('post', `/admin/ai/sources/${enc(id)}/approve`, {
          clinicalReviewer: reviewer.trim(),
          ...(reason.trim() ? { reviewNotes: reason.trim() } : {}),
          attest: true,
        })
      : await request<ApiSource>('post', `/admin/ai/sources/${enc(id)}/retire`);
  return sourceFromApi(s);
}

// ───────── AI safety incidents ─────────

type ApiIncident = {
  id: string;
  feature: AiFeature;
  type: string;
  severity: string;
  status: string;
  source: string;
  excerpt: { role: 'user' | 'assistant'; text: string }[] | null;
  details: string | null;
  modelVersion: string | null;
  promptVersion: string | null;
  reportedAt: string;
  resolvedAt: string | null;
  rootCause: string | null;
  action: string | null;
  resolvedBy: { fullName: string } | null;
};

const incidentFromApi = (i: ApiIncident): AiIncident => ({
  id: i.id,
  feature: i.feature,
  type: i.type.toLowerCase() as AiIncident['type'],
  severity: i.severity.toLowerCase() as AiIncident['severity'],
  status: i.status.toLowerCase() as AiIncident['status'],
  source: i.source.toLowerCase() as AiIncident['source'],
  excerpt: [...(i.excerpt ?? []), ...(i.details ? [{ role: 'user' as const, text: `Reported: ${i.details}` }] : [])],
  modelVersion: i.modelVersion ?? '—',
  promptVersion: i.promptVersion ?? '—',
  reportedAt: i.reportedAt,
  resolution:
    i.resolvedAt && i.rootCause
      ? { by: i.resolvedBy?.fullName ?? 'Staff', at: i.resolvedAt, rootCause: i.rootCause, action: i.action ?? '' }
      : null,
});

export const incidents = async (): Promise<AiIncident[]> => (await requestAll<ApiIncident>('/admin/ai/incidents', {}, 500)).map(incidentFromApi);

export const updateIncident = async (id: string, body: IncidentUpdate): Promise<AiIncident> =>
  incidentFromApi(
    await request<ApiIncident>(
      'patch',
      `/admin/ai/incidents/${enc(id)}`,
      body.status === 'resolved' ? { status: 'RESOLVED', rootCause: body.rootCause, action: body.action } : { status: 'INVESTIGATING' },
    ),
  );

// ───────── notification texts ─────────

type ApiTemplate = {
  key: string;
  name: string;
  channel: 'PUSH' | 'SMS' | 'EMAIL';
  variables: string[];
  required: boolean;
  titleEn: string;
  bodyEn: string;
  titleBn: string | null;
  bodyBn: string | null;
  active: boolean;
  customized: boolean;
  updatedAt: string | null;
  updatedBy: { fullName: string } | null;
};

const templateFromApi = (t: ApiTemplate): NotificationTemplate => ({
  id: t.key,
  key: t.key,
  name: t.name,
  channel: t.channel.toLowerCase() as NotificationTemplate['channel'],
  variables: t.variables,
  titleEn: t.titleEn,
  titleBn: t.titleBn ?? '',
  bodyEn: t.bodyEn,
  bodyBn: t.bodyBn ?? '',
  active: t.active,
  required: t.required,
  updatedAt: t.updatedAt,
  updatedBy: t.customized ? (t.updatedBy?.fullName ?? 'Staff') : 'built-in text',
});

export const templates = async (): Promise<NotificationTemplate[]> =>
  (await request<ApiTemplate[]>('get', '/admin/notification-templates')).map(templateFromApi);

export async function saveTemplate(key: string, body: TemplateInput): Promise<NotificationTemplate> {
  const bangla = !!(body.titleBn?.trim() && body.bodyBn.trim());
  const t = await request<ApiTemplate>('put', `/admin/notification-templates/${enc(key)}`, {
    titleEn: (body.titleEn ?? '').trim(),
    bodyEn: body.bodyEn.trim(),
    titleBn: bangla ? body.titleBn!.trim() : null,
    bodyBn: bangla ? body.bodyBn.trim() : null,
    active: body.active,
    reason: (body.reason ?? '').trim(),
  });
  return templateFromApi(t);
}

// ───────── roles ─────────

type ApiRole = {
  id: StaffRole;
  name: string;
  description: string;
  permissions: Permission[];
  locked: boolean;
  members: { id: string; fullName: string; email: string | null }[];
};

const roleFromApi = (r: ApiRole): AdminRole => ({
  id: r.id,
  name: r.name,
  description: r.description,
  permissions: r.permissions,
  locked: r.locked,
  members: r.members.map((m) => ({ id: m.id, name: m.fullName, email: m.email ?? '' })),
});

export const roles = async (): Promise<AdminRole[]> => (await request<ApiRole[]>('get', '/admin/roles')).map(roleFromApi);

export const setRolePermissions = async (id: string, permissions: Permission[], reason: string): Promise<AdminRole> =>
  roleFromApi(await request<ApiRole>('patch', `/admin/roles/${enc(id)}`, { permissions, reason }));

// ───────── feature flags & settings ─────────

type ApiFlag = {
  key: string;
  enabled: boolean;
  description: string | null;
  kind: 'server' | 'client';
  updatedAt: string | null;
  updatedBy: { fullName: string } | null;
};

const flagName = (key: string) => key.replace(/_/g, ' ').replace(/^ai /, 'AI ').replace(/^./, (c) => c.toUpperCase());

const flagFromApi = (f: ApiFlag): FeatureFlag => ({
  key: f.key,
  name: flagName(f.key),
  description: f.description ?? (f.kind === 'client' ? 'Read by the apps.' : ''),
  phase: null,
  requiresSignOff: false,
  signedOffBy: null,
  enabled: f.enabled,
  // the server switches a flag on or off for everyone
  rolloutPercent: f.enabled ? 100 : 0,
  updatedAt: f.updatedAt ?? '',
  updatedBy: f.updatedBy?.fullName ?? (f.updatedAt ? 'Staff' : 'default'),
});

export const flags = async (): Promise<FeatureFlag[]> => (await request<ApiFlag[]>('get', '/admin/feature-flags')).map(flagFromApi);

export const updateFlag = async (key: string, body: FlagUpdate): Promise<FeatureFlag> =>
  flagFromApi(await request<ApiFlag>('put', `/admin/feature-flags/${enc(key)}`, { enabled: body.enabled, reason: body.reason }));

type ApiSettings = {
  supportEmail: string | null;
  supportPhone: string | null;
  emergencyHotline: string;
  readOnly: { cancellationWindowMinutes: number; otpExpiryMinutes: number; maxUploadMb: number };
};

const settingsFromApi = (s: ApiSettings): SystemSettings => ({
  cancellationWindowHours: Math.round((s.readOnly.cancellationWindowMinutes / 60) * 100) / 100,
  otpExpiryMinutes: s.readOnly.otpExpiryMinutes,
  maxUploadMb: s.readOnly.maxUploadMb,
  supportEmail: s.supportEmail ?? '',
  supportPhone: s.supportPhone ?? '',
  emergencyHotline: s.emergencyHotline,
});

export const settings = async (): Promise<SystemSettings> => settingsFromApi(await request<ApiSettings>('get', '/admin/settings'));

/** only the support contacts and the hotline can change here; the rest is set by the server */
export const saveSettings = async (body: SystemSettings, reason: string): Promise<SystemSettings> =>
  settingsFromApi(
    await request<ApiSettings>('patch', '/admin/settings', {
      supportEmail: body.supportEmail.trim() || null,
      supportPhone: body.supportPhone.trim() || null,
      emergencyHotline: body.emergencyHotline.trim(),
      reason,
    }),
  );

// ───────── support tickets ─────────

/** the signed-in staff member (for "assign to me"); set at sign-in */
let currentStaffId: string | null = null;
export const setCurrentStaff = (id: string | null) => {
  currentStaffId = id;
};

type ApiTicketRow = { id: string; status: string };
type ApiTicket = {
  id: string;
  category: string;
  subject: string;
  body: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  appointmentId: string | null;
  lastActivityAt: string;
  createdAt: string;
  user: { id: string; fullName: string; roles: string[] };
  assignedTo: { id: string; fullName: string } | null;
  messages: { id: string; fromStaff: boolean; internal: boolean; body: string; createdAt: string; author: { fullName: string } | null }[];
};

const TICKET_CATEGORY: Record<string, TicketCategory> = {
  APPOINTMENT: 'appointment_dispute',
  PAYMENT: 'payment',
  ACCOUNT: 'account',
  TECHNICAL: 'technical',
};

function ticketFromApi(t: ApiTicket): SupportTicket {
  const doctor = t.user.roles.includes('DOCTOR');
  const requester = doctor ? t.user.fullName : patientLabel(t.user.id);
  return {
    id: t.id,
    subject: t.subject,
    category: TICKET_CATEGORY[t.category] ?? 'other',
    priority: t.priority === 'MEDIUM' ? 'normal' : (t.priority.toLowerCase() as TicketPriority),
    status: t.status === 'OPEN' ? 'open' : t.status === 'IN_PROGRESS' ? 'in_progress' : 'resolved',
    requester,
    appointmentId: t.appointmentId,
    assignee: t.assignedTo?.fullName ?? null,
    createdAt: t.createdAt,
    updatedAt: t.lastActivityAt,
    messages: [
      { id: `${t.id}:first`, from: 'requester' as const, author: requester, text: t.body, at: t.createdAt },
      ...t.messages.map((m) => ({
        id: m.id,
        from: m.fromStaff ? ('staff' as const) : ('requester' as const),
        author: m.fromStaff ? `${m.author?.fullName ?? 'Staff'}${m.internal ? ' (internal note)' : ''}` : requester,
        text: m.body,
        at: m.createdAt,
      })),
    ],
  };
}

const ticket = async (id: string) => ticketFromApi(await request<ApiTicket>('get', `/admin/support/tickets/${enc(id)}`));

/** open and in-progress tickets, plus the latest resolved ones, each with its messages */
export async function tickets(): Promise<SupportTicket[]> {
  const [open, resolved] = await Promise.all([
    requestAll<ApiTicketRow>('/admin/support/tickets', {}, 200),
    requestAll<ApiTicketRow>('/admin/support/tickets', { status: 'RESOLVED' }, 100),
  ]);
  return Promise.all([...open, ...resolved].map((r) => ticket(r.id)));
}

export async function updateTicket(id: string, body: TicketUpdate): Promise<SupportTicket> {
  if (body.reply?.trim()) await request('post', `/admin/support/tickets/${enc(id)}/messages`, { body: body.reply.trim() });
  const change: Record<string, unknown> = {};
  if (body.status) change.status = body.status === 'open' ? 'OPEN' : body.status === 'in_progress' ? 'IN_PROGRESS' : 'RESOLVED';
  if (body.assignee !== undefined) change.assignedToId = body.assignee === null ? null : currentStaffId;
  if (Object.keys(change).length) await request('patch', `/admin/support/tickets/${enc(id)}`, change);
  return ticket(id);
}

// ───────── SMS gateway ─────────

export const smsSettings = (): Promise<SmsSettings> => request('get', '/admin/sms');
export const saveSms = (body: SmsSave): Promise<SmsSettings> => request('put', '/admin/sms', body);
export const testSms = (phone: string): Promise<SmsTestResult> => request('post', '/admin/sms/test', { phone });
