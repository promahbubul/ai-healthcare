/**
 * API contract for the AI features (readme §4.8–4.15).
 * The backend lives in a separate project and must return these shapes.
 * Every success response is wrapped as `{ data: T }`, every error as
 * `{ error: { code, message, details? } }`. See docs/backend-api-prompt.md.
 */

/** Text the server sends in both languages; the app shows one by the user's setting. */
export type Localized = { bn: string; en: string };

export type Specialty = { slug: string; nameEn: string; nameBn: string };

export type EmergencyGuidance = {
  isEmergency: true;
  matched: { id: string; label: Localized }[];
  message: Localized;
  supportMessage?: Localized;
  hotline: string;
};

// ───────── 4.8 Symptom triage ─────────

export type Urgency = 'EMERGENCY' | 'WITHIN_24_HOURS' | 'WITHIN_A_WEEK' | 'ROUTINE';

export type TriageRequest = {
  symptoms: string;
  durationDays?: number;
  /** 1–10 */
  severity?: number;
  age?: number;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  isPregnant?: boolean;
  /** answers to the previous round's clarifyingQuestions */
  followUpAnswers?: { question: string; answer: string }[];
};

export type TriageResponse = {
  sessionId: string;
  /** RULES = matched an emergency rule, no AI call was made */
  source: 'RULES' | 'AI';
  urgency: Urgency;
  emergency: EmergencyGuidance | null;
  needsMoreInfo: boolean;
  clarifyingQuestions: Localized[];
  specialty: Specialty | null;
  reason: Localized | null;
  warningSigns: Localized[];
  disclaimer: Localized;
  /** real API: the AI could not place it (too vague, or not a health question); `reason` says what to do */
  outcome?: 'unclear' | 'not_health';
};

// ───────── 4.9 Drug interaction & allergy check ─────────

export type FindingSeverity = 'MINOR' | 'MODERATE' | 'MAJOR' | 'CONTRAINDICATED';

export type DrugCheckRequest = {
  medicines: string[];
  includeMyMedications: boolean;
  explain: boolean;
  language: 'bn' | 'en';
};

export type DrugFinding = {
  id: string;
  /** CAUTION and UNVERIFIED come from the real API (UNVERIFIED = the AI raised it, no reviewed source backs it) */
  type: 'INTERACTION' | 'ALLERGY' | 'DUPLICATE' | 'CAUTION' | 'UNVERIFIED';
  severity: FindingSeverity;
  medicines: string[];
  /** from the licensed drug database / allergy record, never AI-generated */
  description: string;
  source: string;
  /** plain-language explanation (AI), only when explain = true */
  explanation: string | null;
};

export type DrugCheckResponse = {
  checked: { input: string; genericName: string; brand: string | null }[];
  /** names we could not identify: shown as "could not check", never as safe */
  couldNotCheck: string[];
  findings: DrugFinding[];
  noIssuesFound: boolean;
  summary: string | null;
  advice: Localized;
  disclaimer: Localized;
  /** real API: why the AI part did not run (only the allergy and duplicate rules were checked) */
  aiSkipped?: 'consent' | 'unavailable' | 'declined' | null;
};

// ───────── 4.10 Medicine guide ─────────

export type MedicineBrand = {
  id: string;
  brandName: string;
  strength: string | null;
  dosageForm: string | null;
  manufacturer: string | null;
};

export type MedicineSearchResponse = {
  brands: (MedicineBrand & { generic: { id: string; name: string } })[];
  /** generics whose name matches, plus the generic of every matched brand */
  generics: { id: string; name: string; drugClass: string | null }[];
};

export type MedicineGuide = {
  usedFor: string[];
  howToTake: string[];
  commonSideEffects: string[];
  seriousWarnings: string[];
  doNotTakeIf: string[];
  storage: string[];
  sourceIncomplete: boolean;
};

export type MedicineGuideResponse = {
  generic: { id: string; name: string; drugClass: string | null };
  commonBrands: MedicineBrand[];
  /** false when no clinician-reviewed source exists: no AI text is generated then */
  available: boolean;
  message: Localized | null;
  language: 'bn' | 'en';
  guide: MedicineGuide | null;
  source: { name: string; reviewedAt: string | null; version: number | null } | null;
  /** real API: why there is no guide (consent, unavailable, no reviewed source) */
  unavailableReason?: string | null;
  disclaimer: Localized;
};

// ───────── 4.11 Pre-consultation intake ─────────

export type AnswerValue = string | number | boolean | string[];
export type IntakeAnswers = Record<string, AnswerValue>;

export type IntakeQuestion = {
  id: string;
  type: 'text' | 'number' | 'boolean' | 'choice' | 'multi';
  label: Localized;
  required: boolean;
  options?: { value: string; label: Localized }[];
};

export type IntakeQuestionsResponse = {
  questions: IntakeQuestion[];
  /** values from the patient's profile, to confirm or edit */
  prefill: IntakeAnswers;
};

export type IntakeForm = {
  id: string;
  appointmentId: string;
  status: 'DRAFT' | 'SUBMITTED';
  answers: IntakeAnswers;
  submittedAt: string | null;
  updatedAt: string;
};

export type SubmitIntakeResponse = {
  id: string;
  status: 'SUBMITTED';
  submittedAt: string;
  emergency: EmergencyGuidance | null;
};

// ───────── 4.12 After-visit summary ─────────

export type AfterVisitSummary = {
  id: string;
  appointmentId: string;
  language: 'bn' | 'en';
  status: 'RELEASED';
  content: {
    overview: string;
    medicines: { name: string; howToTake: string; duration: string; notes: string }[];
    testsToDo: string[];
    followUp: string;
    warningSigns: string[];
    otherAdvice: string[];
  };
  releasedAt: string;
  label: Localized;
  disclaimer: Localized;
};

// ───────── 4.13 Smart doctor matching ─────────

export type MatchRequest = {
  /** free text, e.g. "বাচ্চার ৩ দিন ধরে জ্বর" */
  need?: string;
  specialtySlug?: string;
  district?: string;
  maxFee?: number;
  type?: 'ONLINE' | 'IN_PERSON';
  language?: 'bn' | 'en';
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  limit?: number;
};

export type MatchedDoctor = {
  doctorId: string;
  name: string;
  specialties: Specialty[];
  hospital: string | null;
  district: string | null;
  consultationFee: number;
  offersOnline: boolean;
  offersInPerson: boolean;
  rating: { average: number; count: number };
  nextAvailableAt: string | null;
  whySuggested: Localized[];
};

export type MatchResponse = {
  specialty: (Specialty & { source: 'REQUEST' | 'AI' }) | null;
  /** real API: the symptoms sounded like an emergency, so no doctor list */
  emergency?: EmergencyGuidance | null;
  results: MatchedDoctor[];
};

// ───────── 4.15 Reviews ─────────

export type CreateReviewRequest = { appointmentId: string; rating: number; comment?: string };

export type MyReview = {
  id: string;
  appointmentId: string;
  rating: number;
  comment: string | null;
  /** PENDING = waiting for an admin check */
  status: 'PUBLISHED' | 'PENDING' | 'HIDDEN';
  createdAt: string;
};

export type CreateReviewResponse = { review: MyReview; message: Localized };

// ───────── Support tickets (backend: /api/v1/support/tickets) ─────────

export type TicketCategory = 'ACCOUNT' | 'APPOINTMENT' | 'PAYMENT' | 'TECHNICAL' | 'MEDICAL_RECORD' | 'PRIVACY' | 'OTHER';
export type TicketStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type SupportTicket = {
  id: string;
  category: TicketCategory;
  subject: string;
  /** the requester's first message */
  body: string;
  status: TicketStatus;
  priority: TicketPriority;
  appointmentId: string | null;
  /** set when support first replied */
  firstResponseAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  lastActivityAt: string;
  createdAt: string;
};

/** Replies after the first message. Staff are shown as "Support", never by name. */
export type SupportMessage = { id: string; fromStaff: boolean; body: string; createdAt: string };

export type SupportTicketDetail = SupportTicket & { messages: SupportMessage[] };

export type CreateTicketRequest = {
  category: TicketCategory;
  /** 3–200 characters */
  subject: string;
  /** 10–5000 characters */
  body: string;
  /** only an appointment the user took part in */
  appointmentId?: string;
};

export type Paginated<T> = { items: T[]; meta: { page: number; pageSize: number; total: number; totalPages: number } };

// ───────── Video visits (Google Meet) ─────────

/** why joining is not possible now */
export type VideoBlock = 'NOT_ONLINE' | 'NOT_CONFIRMED' | 'VISIT_ENDED' | 'TOO_EARLY' | 'CALL_NOT_OPEN';

/** GET /appointments/:id/video */
export type VideoState = {
  appointmentId: string;
  online: boolean;
  /** the doctor has given the Meet link */
  ready: boolean;
  opensAt: string;
  blockedBy: VideoBlock | null;
  /** patient side: the Google account they join with */
  email?: string | null;
  /** the doctor's online queue that day (numbers only) */
  queue: VideoQueue | null;
  /** doctor side: whom to let in, and the link they gave */
  patientEmail?: string | null;
  joinUrl?: string | null;
  /** doctor side: the next patient still waiting without a link */
  next?: { appointmentId: string; serial: number; patientName: string } | null;
  /** doctor side: the link sent most recently today, to reuse */
  lastLink?: string | null;
};

export type VideoQueue = {
  serial: number;
  total: number;
  /** serial being seen now; null between patients */
  nowServing: number | null;
  /** waiting patients booked before this one */
  ahead: number;
};

/** POST /appointments/:id/video/join */
export type VideoJoin = { joinUrl: string; email: string };

// ---- online visit payments (SSLCommerz) ----

export type ApiPaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED' | 'CANCELLED';

/** the appointment's `payment`, as the patient sees it */
export type AppointmentPaymentView = {
  status: ApiPaymentStatus;
  amount: string;
  currency: string;
  method: string | null;
  paidAt: string | null;
  /** while unpaid: the SSLCommerz page to pay on */
  payUrl: string | null;
  /** while unpaid: the place is kept until then */
  payBy: string | null;
  refund: { amount: string; reason: string | null; requestedAt: string; refundedAt: string | null } | null;
};

/** what POST /appointments/:id/payment returns (the appointment, trimmed to what the pay screen needs) */
export type PaymentStart = { id: string; status: string; payment: AppointmentPaymentView | null };
