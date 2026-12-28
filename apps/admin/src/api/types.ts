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
  documents: { id: string; name: string; kind: 'bmdc_certificate' | 'degree' | 'national_id' | 'photo'; url: string | null }[];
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

export type VerifyDecision = { decision: 'approved' | 'rejected'; reason: string };

// ───────── §4.15 review moderation ─────────

export type ReviewStatus = 'flagged' | 'published' | 'hidden';
export type ReviewFlagKind = 'abusive' | 'personal_data' | 'burst' | 'same_device' | 'new_account' | 'duplicate_text' | 'doctor_report';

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

export type AdminSession = { name: string; email: string; token: string };
