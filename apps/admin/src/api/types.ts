/**
 * Admin API contract (readme §9 "Admin", §4.14, §4.15).
 * The backend lives in a separate project and must return these shapes inside { data }.
 * Admin screens never receive clinical content (readme §2): no reasons for visit,
 * records or notes, and patients are shown by a masked label.
 */

export type Role = 'patient' | 'doctor' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'pending';

export type AdminUser = {
  id: string;
  name: string;
  phone: string; // +8801XXXXXXXXX
  email: string | null;
  role: Role;
  status: UserStatus;
  createdAt: string; // ISO, UTC
  lastActiveAt: string | null;
};

export type DailyCount = { date: string /* YYYY-MM-DD */; completed: number; cancelled: number; noShow: number };
export type DailySignups = { date: string; patients: number; doctors: number };

export type Overview = {
  totals: {
    patients: number;
    doctors: number;
    pendingVerifications: number;
    flaggedReviews: number;
    appointmentsToday: number;
    activeUsers7d: number;
    openTickets: number;
    openIncidents: number; // new or investigating
  };
  appointmentsByDay: DailyCount[]; // last 14 days, oldest first
  signupsByDay: DailySignups[]; // last 14 days, oldest first
};

// ───────── §4.14 doctor verification ─────────

export type VerificationStatus = 'pending' | 'approved' | 'rejected';
export type CheckResult = 'match' | 'mismatch' | 'unavailable';
export type CheckField = 'name' | 'bmdc_number' | 'photo' | 'expiry' | 'registry';

export type DoctorVerification = {
  id: string;
  doctorId: string;
  doctorName: string;
  phone: string;
  specialty: string;
  /** what the doctor typed in the application */
  submitted: { name: string; bmdcNumber: string; qualification: string };
  documents: VerificationDocument[];
  /** claims a specialist degree (FCPS, MD, MS…); its certificate is then required */
  isSpecialist: boolean;
  specialistDegree: string | null;
  /** applied in the app, or added by an admin who met the doctor */
  source: 'app' | 'admin';
  addedBy: string | null;
  submittedAt: string;
  status: VerificationStatus;
  /** AI only flags; the admin decides (readme §4.14) */
  ai: {
    extracted: { name: string | null; bmdcNumber: string | null; qualification: string | null; registrationExpiry: string | null };
    checks: { field: CheckField; result: CheckResult; note: string }[];
    modelVersion: string;
  } | null;
  review: { reviewer: string; at: string; reason: string } | null;
};

/** the papers an application can carry; BMDC and both NID sides always, the degree for specialists */
export type DocumentKind = 'bmdc_certificate' | 'nid_front' | 'nid_back' | 'specialist_degree' | 'photo';
export type VerificationDocument = { id: string; name: string; kind: DocumentKind; url: string | null };

/** a doctor the admin met in person, with their papers */
export type AddDoctorInput = {
  fullName: string;
  phone: string;
  email: string | null;
  temporaryPassword: string;
  bmdcNumber: string;
  specialtyId: string;
  experienceYears: number;
  consultationFee: number;
  languages: string[];
  isSpecialist: boolean;
  specialistDegree: string | null;
};

export type VerifyDecision = { decision: 'approved' | 'rejected'; reason: string };

// ───────── §4.15 review moderation ─────────

export type ReviewStatus = 'flagged' | 'published' | 'hidden';
export type ReviewFlagKind =
  | 'abusive'
  | 'personal_data'
  | 'burst'
  | 'same_device'
  | 'new_account'
  | 'duplicate_text'
  | 'doctor_report'
  | 'contact_or_link'
  | 'spam'
  | 'likely_fake'
  | 'off_topic'
  | 'sensitive_health'
  | 'rating_mismatch'
  | 'ai_not_checked';

export type ModeratedReview = {
  id: string;
  doctorName: string;
  patientLabel: string; // masked, e.g. "Patient #4821"
  rating: 1 | 2 | 3 | 4 | 5;
  text: string;
  createdAt: string;
  verifiedAppointment: boolean;
  status: ReviewStatus;
  flags: { kind: ReviewFlagKind; source: 'ai' | 'rule' | 'doctor'; detail: string }[];
  moderation: { moderator: string; at: string; reason: string } | null;
};

export type ModerateReview = { status: 'published' | 'hidden'; reason: string };

// ───────── appointments (monitoring only) ─────────

export type AppointmentStatus = 'booked' | 'completed' | 'cancelled' | 'no_show';

export type AdminAppointment = {
  id: string;
  patientLabel: string;
  doctorName: string;
  specialty: string;
  startsAt: string;
  type: 'in_person' | 'video';
  status: AppointmentStatus;
  fee: number; // BDT
};

// ───────── audit ─────────

export type AuditLog = {
  id: string;
  at: string;
  actor: string;
  action: string; // e.g. "doctor.verify.approved"
  target: string;
  detail: string;
  ip: string;
};

export type SetUserStatus = { status: 'active' | 'suspended'; reason: string };

export type StaffRole = 'ADMIN' | 'SUPPORT';
export type AdminSession = {
  name: string;
  email: string;
  token: string;
  roles: StaffRole[];
  /** what this person may open; an ADMIN has every permission */
  permissions: Permission[];
};

// ───────── clinics & specialties ─────────

export type Specialty = { id: string; nameEn: string; nameBn: string; doctorCount: number; active: boolean };
export type SpecialtyInput = { nameEn: string; nameBn: string; active: boolean };

export type Clinic = {
  id: string;
  name: string;
  area: string; // e.g. "Dhanmondi, Dhaka"
  address: string;
  phone: string;
  doctorCount: number;
  status: 'active' | 'inactive';
};
export type ClinicInput = { name: string; area: string; address: string; phone: string };

// ───────── support tickets (incl. appointment disputes) ─────────

export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';
export type TicketCategory = 'appointment_dispute' | 'payment' | 'account' | 'technical' | 'other';

export type SupportTicket = {
  id: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  requester: string; // masked label, e.g. "Patient #4821" or a doctor's name
  appointmentId: string | null;
  assignee: string | null;
  createdAt: string;
  updatedAt: string;
  messages: { id: string; from: 'requester' | 'staff'; author: string; text: string; at: string }[];
};
export type TicketUpdate = { status?: TicketStatus; assignee?: string | null; reply?: string };

// ───────── AI knowledge sources (readme §4.2, table ai_sources) ─────────

export type SourceStatus = 'draft' | 'approved' | 'retired';
export type AiFeature = 'assistant' | 'triage' | 'drug_check' | 'medicine_guide' | 'report_explain' | 'visit_summary';

export type AiSource = {
  id: string;
  title: string;
  publisher: string;
  sourceUrl: string | null;
  license: string;
  version: number;
  status: SourceStatus;
  usedBy: AiFeature[];
  chunks: number; // indexed passages
  reviewedBy: string | null; // clinician who approved it
  reviewedAt: string | null;
  updatedAt: string;
};
export type AiSourceInput = {
  title: string;
  publisher: string;
  sourceUrl: string;
  license: string;
  usedBy: AiFeature[];
  /** the reviewed text itself (API); "# Heading" lines start sections */
  content?: string;
};

// ───────── AI safety incidents (readme §4.7) ─────────

export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentStatus = 'new' | 'investigating' | 'resolved';
export type IncidentType = 'unsafe_advice' | 'missed_emergency' | 'fabricated_citation' | 'privacy' | 'wrong_language' | 'other';

export type AiIncident = {
  id: string;
  feature: AiFeature;
  type: IncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  source: 'user_report' | 'safety_filter' | 'doctor_report' | 'red_team';
  /** de-identified excerpt: no names, numbers or record IDs */
  excerpt: { role: 'user' | 'assistant'; text: string }[];
  modelVersion: string;
  promptVersion: string;
  reportedAt: string;
  resolution: { by: string; at: string; rootCause: string; action: string } | null;
};
export type IncidentUpdate =
  | { status: 'investigating' }
  | { status: 'resolved'; rootCause: string; action: string };

// ───────── notification templates ─────────

export type Channel = 'push' | 'sms' | 'email';
export type NotificationTemplate = {
  id: string;
  key: string; // e.g. "appointment.reminder"
  name: string;
  channel: Channel;
  variables: string[]; // allowed {{placeholders}}
  /** push title (API); the demo has body text only */
  titleEn?: string;
  titleBn?: string;
  bodyEn: string;
  bodyBn: string;
  active: boolean;
  /** security notices cannot be switched off */
  required?: boolean;
  /** null: the built-in text is in use */
  updatedAt: string | null;
  updatedBy: string;
};
export type TemplateInput = { titleEn?: string; titleBn?: string; bodyEn: string; bodyBn: string; active: boolean; reason?: string };

// ───────── roles & permissions ─────────

export type Permission =
  | 'users.view'
  | 'users.suspend'
  | 'doctors.verify'
  | 'reviews.moderate'
  | 'appointments.view'
  | 'support.handle'
  | 'clinics.manage'
  | 'ai.sources.manage'
  | 'ai.incidents.manage'
  | 'notifications.manage'
  | 'roles.manage'
  | 'settings.manage'
  | 'audit.view'
  | 'payments.manage'
  | 'privacy.manage';

export type AdminRole = {
  id: string;
  name: string;
  description: string;
  permissions: Permission[];
  locked: boolean; // super admin cannot be edited
  members: { id: string; name: string; email: string }[];
};

// ───────── feature flags & settings ─────────

export type FeatureFlag = {
  key: string;
  name: string;
  description: string;
  /** readme §4.16 rollout phase, when it is an AI feature */
  phase: 1 | 2 | 3 | null;
  /** phase 3 features need a recorded clinical sign-off before they can be turned on */
  requiresSignOff: boolean;
  signedOffBy: string | null;
  enabled: boolean;
  rolloutPercent: number; // 0–100
  updatedAt: string;
  updatedBy: string;
};
export type FlagUpdate = { enabled: boolean; rolloutPercent: number; signedOffBy?: string; reason: string };

export type SystemSettings = {
  cancellationWindowHours: number;
  otpExpiryMinutes: number;
  maxUploadMb: number;
  supportEmail: string;
  supportPhone: string;
  emergencyHotline: string;
};

// ───────── Payments (online visit fees through SSLCommerz) ─────────
// Shapes of GET /admin/payments*, as the backend sends them. Money is a string with 2 decimals.

export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED' | 'CANCELLED';

export type CommissionRate = {
  id: string;
  percent: string; // "10.00"
  note: string | null;
  createdAt: string;
  createdBy: { id: string; fullName: string };
};

export type CommissionInfo = {
  /** null: never set, no commission is taken */
  current: CommissionRate | null;
  percent: string;
  history: CommissionRate[];
};

export type AdminPayment = {
  id: string;
  status: PaymentStatus;
  provider: string;
  transactionId: string;
  bankTransactionId: string | null;
  amount: string;
  currency: string;
  commissionPercent: string;
  commissionAmount: string;
  doctorAmount: string;
  /** what reached us after the gateway's fee */
  storeAmount: string | null;
  method: string | null;
  paidAt: string | null;
  failureReason: string | null;
  refund: { amount: string | null; reason: string | null; requestedAt: string; refundedAt: string | null; attempts: number; error: string | null } | null;
  createdAt: string;
  appointment: {
    id: string;
    type: 'ONLINE' | 'IN_PERSON';
    status: string;
    startsAt: string;
    doctor: { id: string; fullName: string };
    patient: { id: string; label: string };
  };
};

export type PaymentTotals = {
  paidCount: number;
  refundCount: number;
  gross: string;
  commission: string;
  doctorShare: string;
  refunded: string;
  gatewayFees: string;
};

export type PaymentSummary = {
  from: string;
  to: string;
  currency: string;
  totals: PaymentTotals;
  doctors: (PaymentTotals & { doctorId: string; doctorName: string })[];
  pendingRefunds: number;
};

// ───────── SMS gateway (codes to phone numbers) ─────────
// TEST: numbers are verified with the fixed code and nothing is sent. SMS: codes go out through the gateway.

export type SmsMode = 'TEST' | 'SMS';
export type SmsPair = { name: string; value: string };
export type SmsGateway = {
  provider: string;
  method: 'GET' | 'POST';
  url: string;
  bodyType: 'FORM' | 'JSON';
  params: SmsPair[];
  headers: SmsPair[];
  /** +8801712345678 (E164), 8801712345678 (COUNTRY) or 01712345678 (LOCAL) */
  phoneFormat: 'E164' | 'COUNTRY' | 'LOCAL';
  senderId: string;
  successContains: string;
  template: string;
};
export type SmsSettings = SmsGateway & {
  mode: SmsMode;
  configured: boolean;
  hasApiKey: boolean;
  hasApiSecret: boolean;
  testCode: string;
  updatedAt: string | null;
  updatedBy: { id: string; fullName: string } | null;
};
export type SmsSave = SmsGateway & { mode: SmsMode; apiKey?: string; apiSecret?: string; clearApiSecret?: boolean; reason: string };
export type SmsTestResult = { ok: boolean; status: number | null; response: string };
