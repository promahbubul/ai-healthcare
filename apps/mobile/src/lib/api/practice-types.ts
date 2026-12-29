import type { VideoJoin, VideoState } from './types';

export type { VideoJoin, VideoState };
/**
 * Doctor-side API shapes. Copied from the backend (ai-healthcare-backend):
 * doctor.service getMyDoctorProfile, appointment.service toView,
 * prescription.service toView, intake/visit-summary present(),
 * doctor-patients.service. Dates arrive as ISO strings.
 */

export type VerificationStatus = 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export type SpecialtyRef = { id: string; name: string; nameBn: string | null };

export type MyDoctorProfile = {
  id: string;
  fullName: string;
  bio: string | null;
  experienceYears: number | null;
  /** decimal as a string, e.g. "800" */
  consultationFee: string | null;
  currency: string;
  languages: string[];
  verified: boolean;
  specialties: SpecialtyRef[];
  clinics: { id: string; name: string; city: string | null; role: string | null }[];
  registrationNumber: string | null;
  verificationStatus: VerificationStatus;
  /** false = every booking waits for the doctor to confirm it */
  autoConfirmBookings: boolean;
  latestVerification: {
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    reviewNotes: string | null;
    reviewedAt: string | null;
    createdAt: string;
    /** Certificate for this application. null = none uploaded yet. */
    documentStatus?: CredentialDocumentStatus | null;
    documentMimeType?: string | null;
    documentUploadedAt?: string | null;
    /** claims a specialist degree; its certificate is then required */
    isSpecialist?: boolean;
    specialistDegree?: string | null;
    /** every paper the application asks for, uploaded or not */
    documents?: VerificationDocumentView[];
    /** required papers not uploaded yet; an admin cannot approve until this is empty */
    missingDocuments?: DocumentKind[];
  } | null;
};

/** The papers an application carries: BMDC certificate, NID front and back, and a specialist's degree. */
export type DocumentKind = 'BMDC_CERTIFICATE' | 'NID_FRONT' | 'NID_BACK' | 'SPECIALIST_DEGREE';
export type VerificationDocumentView = {
  kind: DocumentKind;
  label: string;
  required: boolean;
  status: CredentialDocumentStatus | null;
  mimeType: string | null;
  uploadedAt: string | null;
};
/** URL segment of each paper: /doctors/me/documents/:kind */
export const DOCUMENT_PATH: Record<DocumentKind, string> = {
  BMDC_CERTIFICATE: 'bmdc-certificate',
  NID_FRONT: 'nid-front',
  NID_BACK: 'nid-back',
  SPECIALIST_DEGREE: 'specialist-degree',
};
/** POST /doctors/me/documents/:kind/complete */
export type UploadedDocument = {
  verificationId: string;
  kind: DocumentKind;
  status: CredentialDocumentStatus | null;
  mimeType: string | null;
  uploadedAt: string | null;
};

/** PENDING_UPLOAD = started but the file never arrived; REJECTED = failed the file check. */
export type CredentialDocumentStatus = 'PENDING_UPLOAD' | 'AVAILABLE' | 'REJECTED';
export type CredentialMime = 'application/pdf' | 'image/jpeg' | 'image/png';

/** Where to send the file (multipart POST straight to storage). */
export type UploadInstructions = {
  method: 'POST';
  url: string;
  fields: Record<string, string>;
  fileField: 'file';
  maxBytes: number;
  expiresAt: string;
};

/** POST /doctors/me/credential-document */
export type StartCredentialUploadResponse = { verificationId: string; upload: UploadInstructions };
/** POST /doctors/me/credential-document/complete */
export type CredentialDocument = {
  verificationId: string;
  documentStatus: CredentialDocumentStatus | null;
  mimeType: string | null;
  uploadedAt: string | null;
};

/** POST /doctors/apply */
export type ApplyRequest = {
  /** BMDC registration number */
  registrationNumber: string;
  credentialType?: string;
  credentialRef?: string;
  /** claims a specialist degree (FCPS, MD, MS…) */
  isSpecialist?: boolean;
  /** e.g. "FCPS (Medicine)"; required when isSpecialist */
  specialistDegree?: string;
  bio: string;
  experienceYears: number;
  consultationFee: number;
  languages: string[];
  specialtyIds: string[];
};

/** PATCH /doctors/me */
export type UpdateDoctorRequest = Partial<Omit<ApplyRequest, 'registrationNumber' | 'credentialType' | 'credentialRef' | 'isSpecialist' | 'specialistDegree'>> & {
  autoConfirmBookings?: boolean;
};

// ───────── Schedule ─────────

/**
 * A weekly session: the doctor's hours on a weekday, at the clinic (IN_PERSON) or
 * online. Patients book a session on a date and get a serial; it takes at most
 * maxPatients.
 */
export type AvailabilityRule = {
  id?: string;
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  type: 'IN_PERSON' | 'ONLINE';
  maxPatients: number;
};

/** the range the API accepts for maxPatients, and its default */
export const MAX_PATIENTS = { min: 1, max: 100, default: 30 } as const;
export type Availability = { timezone: string; rules: AvailabilityRule[] };
/** PUT /doctors/me/availability replaces the whole week */
export type SetAvailabilityRequest = { timezone: string; rules: Omit<AvailabilityRule, 'id'>[] };

export type TimeOff = { id: string; startsAt: string; endsAt: string; reason: string | null; createdAt: string };
export type CreateTimeOffRequest = { startsAt: string; endsAt: string; reason?: string };

// ───────── Appointments ─────────

export type ApptStatus = 'REQUESTED' | 'CONFIRMED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type ApptAction = 'cancel' | 'reschedule' | 'confirm' | 'checkIn' | 'start' | 'complete' | 'noShow' | 'addNote';

export type ConsultationNote = { id: string; note: string; authorId: string; createdAt: string };

export type DoctorAppointment = {
  id: string;
  status: ApptStatus;
  type: 'IN_PERSON' | 'ONLINE';
  /** for a session booking: when the session starts (every patient in it shares this) */
  startsAt: string;
  endsAt: string;
  timezone: string;
  /** place in its session's queue, in booking order; null when cancelled */
  serial?: number | null;
  reason: string | null;
  fee: { amount: string; currency: string } | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  confirmedAt: string | null;
  checkedInAt: string | null;
  completedAt: string | null;
  rescheduleCount: number;
  createdAt: string;
  doctor: { id: string; fullName: string; specialties: SpecialtyRef[] };
  patient: { id: string; fullName: string; age: number | null; sex: string | null };
  clinic: { id: string; name: string; address: string | null; city: string | null; phone: string | null } | null;
  consultation: {
    id: string;
    status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
    startedAt: string | null;
    endedAt: string | null;
    followUpPlans: { id: string; instructions: string; dueAt: string | null }[];
    prescriptions: { id: string; status: PrescriptionStatus; issuedAt: string | null }[];
    notes: ConsultationNote[];
  } | null;
  /** only the buttons that will work right now */
  allowedActions: ApptAction[];
  /** online visits: whether the call is open (GET /appointments/:id/video for details) */
  video?: { ready: boolean } | null;
};

export type AppointmentScope = 'upcoming' | 'past' | 'all';

/** POST /appointments/:id/complete */
export type CompleteRequest = { followUp?: { instructions: string; dueAt?: string } };

// ───────── Pre-visit intake (doctor view) ─────────

export type DoctorIntake = {
  id: string;
  appointmentId: string;
  status: 'QUESTIONS_READY' | 'SUBMITTED';
  language: 'bn' | 'en';
  chiefComplaint: string;
  details: string | null;
  questions: { id: string; text: string; kind: string }[];
  answers: { questionId: string; answer: string }[];
  submittedAt: string | null;
  updatedAt: string;
  /** AI-prepared, from the patient's words only; null when AI was not allowed */
  summary: {
    summary: string;
    keySymptoms: string[];
    patientConcerns: string[];
    pointsToClarify: string[];
    redFlagsMentioned: string[];
  } | null;
  generatedByAi: boolean;
  /** id of the emergency rule the patient's text matched, if any */
  redFlag: string | null;
  onRecord: {
    allergies: { allergen: string; reaction: string | null; severity: AllergySeverity; source: DataSource }[];
    medications: { medicationName: string; strength: string | null; instructions: string | null; source: DataSource }[];
    conditions: { conditionName: string; status: ConditionStatus; source: DataSource }[];
  };
};

// ───────── Prescriptions ─────────

export type PrescriptionStatus = 'DRAFT' | 'ISSUED' | 'CANCELLED';

export type PrescriptionItemInput = {
  medicineName: string;
  strength?: string;
  /** e.g. "1 tablet" */
  dosage: string;
  route?: string;
  /** e.g. "1+0+1" */
  frequency: string;
  /** e.g. "7 days" */
  duration?: string;
  instructions?: string;
};

export type PrescriptionBody = { diagnosis?: string; notes?: string; items: PrescriptionItemInput[] };

export type Prescription = {
  id: string;
  status: PrescriptionStatus;
  diagnosis: string | null;
  notes: string | null;
  issuedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  appointmentId: string | null;
  items: (Required<Pick<PrescriptionItemInput, 'medicineName' | 'dosage' | 'frequency'>> & {
    id: string;
    strength: string | null;
    route: string | null;
    duration: string | null;
    instructions: string | null;
  })[];
  doctor: { id: string; fullName: string; registrationNumber: string | null; specialties: string[] };
  patient: { id: string; fullName: string; age: number | null; sex: string | null };
  allowedActions: ('update' | 'issue' | 'cancel')[];
};

// ───────── After-visit summary (doctor view) ─────────

export type VisitSummary = {
  id: string;
  appointmentId: string;
  status: 'DRAFT' | 'PUBLISHED';
  language: 'bn' | 'en';
  doctor: { fullName: string };
  overview: string;
  diagnosis: string;
  advice: string[];
  followUp: string;
  warningSigns: string[];
  /** copied from the issued prescription, never written by the AI */
  medicines: { prescriptionItemId: string; name: string; strength: string | null; route: string | null; dose: { text: string } }[];
  generatedByAi: boolean;
  editedByDoctor: boolean;
  reviewedByDoctor: boolean;
  publishedAt: string | null;
  updatedAt: string;
  disclaimer: string;
};

export type UpdateSummaryRequest = Partial<Pick<VisitSummary, 'overview' | 'diagnosis' | 'advice' | 'followUp' | 'warningSigns'>>;

// ───────── Patients (GET /doctors/me/patients) ─────────

export type DataSource = 'PATIENT_REPORTED' | 'CLINICIAN_ENTERED' | 'DEVICE' | 'IMPORTED';
export type AllergySeverity = 'MILD' | 'MODERATE' | 'SEVERE' | 'UNKNOWN';
export type ConditionStatus = 'ACTIVE' | 'RESOLVED' | 'UNKNOWN';

export type MyPatient = {
  id: string;
  fullName: string;
  age: number | null;
  sex: string | null;
  /** completed visits with this doctor */
  visits: number;
  lastVisitAt: string | null;
  nextVisitAt: string | null;
};

export type PatientChart = {
  patient: { id: string; fullName: string; age: number | null; sex: string | null; bloodGroup: string | null; bloodGroupVerified: boolean };
  allergies: { id: string; allergen: string; reaction: string | null; severity: AllergySeverity; source: DataSource; recordedAt: string }[];
  conditions: { id: string; conditionName: string; status: ConditionStatus; source: DataSource; recordedAt: string }[];
  medications: { id: string; medicationName: string; strength: string | null; instructions: string | null; startDate: string | null; source: DataSource }[];
  latestMetrics: { type: string; latest: { value: number; value2: number | null; unit: string; measuredAt: string } | null }[];
  visits: { id: string; startsAt: string; status: ApptStatus; type: 'IN_PERSON' | 'ONLINE'; reason: string | null; completedAt: string | null }[];
  prescriptions: { id: string; status: PrescriptionStatus; diagnosis: string | null; issuedAt: string; itemCount: number }[];
  /** records the patient shared with this doctor */
  sharedRecords: number;
  accessVia: string;
};
