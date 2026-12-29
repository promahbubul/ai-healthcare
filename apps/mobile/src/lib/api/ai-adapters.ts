import type { ApiDoctor } from '@/lib/doctors-store';

import { ApiError, apiRequest } from './client';
import type {
  AfterVisitSummary,
  CreateReviewRequest,
  CreateReviewResponse,
  DrugCheckRequest,
  DrugCheckResponse,
  DrugFinding,
  EmergencyGuidance,
  FindingSeverity,
  Localized,
  MatchedDoctor,
  MatchRequest,
  MatchResponse,
  MedicineGuide,
  MedicineGuideResponse,
  MyReview,
  Specialty,
  TriageRequest,
  TriageResponse,
  Urgency,
} from './types';

/**
 * The real backend's AI tools answer in their own shapes (one language per reply,
 * specialty ids, rule and AI findings apart). These turn them into the app's
 * types, so the screens work the same with the demo and with the server.
 */

const enc = encodeURIComponent;
const both = (text: string): Localized => ({ bn: text, en: text });
const LANG = { bn: 'BN', en: 'EN' } as const;

/* ---- specialties: the id stands in for the slug ---- */

type ApiSpecialty = { id: string; name: string; nameBn: string | null };
const toSpecialty = (s: ApiSpecialty): Specialty => ({ slug: s.id, nameEn: s.name, nameBn: s.nameBn ?? s.name });

let specialtiesCache: Promise<Specialty[]> | null = null;
export function specialties(): Promise<Specialty[]> {
  specialtiesCache ??= apiRequest<ApiSpecialty[]>('GET', '/specialties').then(
    (list) => list.map(toSpecialty),
    (err) => {
      specialtiesCache = null;
      throw err;
    },
  );
  return specialtiesCache;
}

/* ---- triage ---- */

type ApiTriage = {
  kind: 'triage' | 'emergency' | 'unclear' | 'not_health';
  urgency: 'EMERGENCY' | 'URGENT' | 'SOON' | 'ROUTINE' | null;
  message: string;
  specialties: (ApiSpecialty & { reason: string })[];
  disclaimer: string;
  emergency?: { callNumber: string };
};

const URGENCY: Record<NonNullable<ApiTriage['urgency']>, Urgency> = {
  EMERGENCY: 'EMERGENCY',
  URGENT: 'WITHIN_24_HOURS',
  SOON: 'WITHIN_A_WEEK',
  ROUTINE: 'ROUTINE',
};

const emergencyOf = (message: string, callNumber: string): EmergencyGuidance => ({
  isEmergency: true,
  matched: [],
  message: both(message),
  hotline: callNumber,
});

function fromApiTriage(r: ApiTriage): TriageResponse {
  const top = r.specialties[0];
  return {
    sessionId: 'server',
    source: r.kind === 'emergency' ? 'RULES' : 'AI',
    urgency: r.urgency ? URGENCY[r.urgency] : 'ROUTINE',
    emergency: r.kind === 'emergency' ? emergencyOf(r.message, r.emergency?.callNumber ?? '999') : null,
    needsMoreInfo: false,
    clarifyingQuestions: [],
    specialty: top ? toSpecialty(top) : null,
    reason: both(r.kind === 'triage' && top?.reason ? `${r.message} ${top.reason}`.trim() : r.message),
    warningSigns: [],
    disclaimer: both(r.disclaimer),
    ...(r.kind === 'unclear' || r.kind === 'not_health' ? { outcome: r.kind } : {}),
  };
}

const DURATION = (days: number) => (days === 0 ? 'since today' : `for about ${days} day${days === 1 ? '' : 's'}`);
const SEVERITY = (n: number) => (n <= 3 ? 'mild' : n <= 6 ? 'moderate' : 'severe');

/** the server takes one free-text description: duration, severity and answers go into it */
export async function triage(req: TriageRequest): Promise<TriageResponse> {
  const extra = [
    req.durationDays !== undefined ? `It has been going on ${DURATION(req.durationDays)}.` : '',
    req.severity !== undefined ? `It feels ${SEVERITY(req.severity)}.` : '',
    ...(req.followUpAnswers ?? []).map((a) => `${a.question} ${a.answer}`),
  ].filter(Boolean);
  const symptoms = [req.symptoms, ...extra].join('\n').slice(0, 2000);
  const r = await apiRequest<ApiTriage>('POST', '/ai/triage', { symptoms, includeDoctors: false });
  return fromApiTriage(r);
}

/* ---- medicine check ---- */

type Sev = 'HIGH' | 'MODERATE' | 'LOW';
type ApiCheck = {
  medicines: { name: string; origin: 'ENTERED' | 'MY_MEDICATIONS' | 'PRESCRIPTION' }[];
  ruleFindings: { type: 'ALLERGY' | 'DUPLICATE'; severity: 'HIGH' | 'MODERATE'; medicines: string[]; allergen?: string; match?: 'NAME' | 'CLASS'; drugClass?: string }[];
  aiChecked: boolean;
  aiSkippedReason: 'AI_UNAVAILABLE' | 'AI_CONSENT_REQUIRED' | 'AI_DECLINED' | null;
  verifiedFindings: { type: 'INTERACTION' | 'ALLERGY' | 'DUPLICATE' | 'CAUTION'; severity: Sev; medicines: string[]; explanation: string; citations: { title: string }[] }[];
  unverifiedConcerns: { severity: Sev; medicines: string[]; explanation: string }[];
  advice: string;
  disclaimer: string;
};

const SEV: Record<Sev, FindingSeverity> = { HIGH: 'MAJOR', MODERATE: 'MODERATE', LOW: 'MINOR' };
const ORIGIN = { ENTERED: 'You added', MY_MEDICATIONS: 'My medicines', PRESCRIPTION: 'Prescription' } as const;
const SKIPPED = { AI_CONSENT_REQUIRED: 'consent', AI_UNAVAILABLE: 'unavailable', AI_DECLINED: 'declined' } as const;

export async function drugCheck(req: DrugCheckRequest): Promise<DrugCheckResponse> {
  const r = await apiRequest<ApiCheck>('POST', '/ai/medicines/check', {
    medicines: req.medicines.slice(0, 10),
    includeMyMedications: req.includeMyMedications,
    language: LANG[req.language],
  });
  const findings: DrugFinding[] = [
    ...r.ruleFindings.map((f, i) => ({
      id: `rule${i}`,
      type: f.type,
      severity: SEV[f.severity],
      medicines: f.medicines,
      description:
        f.type === 'ALLERGY'
          ? f.match === 'CLASS'
            ? `You recorded an allergy to ${f.allergen}. This medicine is in the same group${f.drugClass ? ` (${f.drugClass})` : ''}.`
            : `You recorded an allergy to ${f.allergen}.`
          : 'These contain the same active ingredient. Taking both can mean too much of it.',
      source: f.type === 'ALLERGY' ? 'Your allergy list' : 'Medicine catalog',
      explanation: null,
    })),
    ...r.verifiedFindings.map((f, i) => ({
      id: `ai${i}`,
      type: f.type,
      severity: SEV[f.severity],
      medicines: f.medicines,
      description: f.explanation,
      source: [...new Set(f.citations.map((c) => c.title))].join(', ') || 'Reviewed drug information',
      explanation: null,
    })),
    ...r.unverifiedConcerns.map((f, i) => ({
      id: `unv${i}`,
      type: 'UNVERIFIED' as const,
      severity: SEV[f.severity],
      medicines: f.medicines,
      description: f.explanation,
      source: 'AI, not confirmed by a reviewed source. Ask your pharmacist.',
      explanation: null,
    })),
  ];
  return {
    checked: r.medicines.map((m) => ({ input: m.name, genericName: ORIGIN[m.origin], brand: null })),
    couldNotCheck: [],
    findings,
    noIssuesFound: findings.length === 0,
    summary: null,
    advice: both(r.advice),
    disclaimer: both(r.disclaimer),
    aiSkipped: r.aiSkippedReason ? SKIPPED[r.aiSkippedReason] : null,
  };
}

/* ---- medicine guide ---- */

type ApiGeneric = { generic: { id: string; name: string; drugClass: string | null }; commonBrands: MedicineGuideResponse['commonBrands'] };
type ApiExplain = {
  kind: 'answer' | 'insufficient';
  reason: string | null;
  message: string | null;
  points: { topic: 'USE' | 'HOW_TO_TAKE' | 'SIDE_EFFECTS' | 'PRECAUTIONS' | 'WHEN_TO_SEEK_HELP'; text: string; citations: { title: string }[] }[];
  disclaimer: string;
};

const TOPIC: Record<ApiExplain['points'][number]['topic'], keyof Omit<MedicineGuide, 'sourceIncomplete'>> = {
  USE: 'usedFor',
  HOW_TO_TAKE: 'howToTake',
  SIDE_EFFECTS: 'commonSideEffects',
  WHEN_TO_SEEK_HELP: 'seriousWarnings',
  PRECAUTIONS: 'doNotTakeIf',
};

export async function medicineGuide(genericId: string, lang: 'bn' | 'en'): Promise<MedicineGuideResponse> {
  const g = await apiRequest<ApiGeneric>('GET', `/medicines/${enc(genericId)}`);
  const r = await apiRequest<ApiExplain>('POST', '/ai/medicines/explain', { medicineName: g.generic.name, language: LANG[lang] });
  const guide: MedicineGuide = { usedFor: [], howToTake: [], commonSideEffects: [], seriousWarnings: [], doNotTakeIf: [], storage: [], sourceIncomplete: false };
  for (const p of r.points) guide[TOPIC[p.topic]].push(p.text);
  guide.sourceIncomplete = Object.values(TOPIC).some((k) => guide[k].length === 0);
  const titles = [...new Set(r.points.flatMap((p) => p.citations.map((c) => c.title)))];
  const answered = r.kind === 'answer' && r.points.length > 0;
  return {
    generic: g.generic,
    commonBrands: g.commonBrands,
    available: answered,
    message: r.message ? both(r.message) : null,
    language: lang,
    guide: answered ? guide : null,
    source: titles.length ? { name: titles.join(', '), reviewedAt: null, version: null } : null,
    disclaimer: both(r.disclaimer),
    unavailableReason: r.reason,
  };
}

/* ---- doctor match ---- */

type ApiMatch = {
  triage: ApiTriage | null;
  doctors: {
    doctor: ApiDoctor;
    reasons: string[];
    rating: { average: number | null; count: number };
    nextAvailable: { startsAt: string } | null;
  }[];
};

const REASON: Record<string, Localized> = {
  SPECIALTY_MATCH: { en: 'Right specialty', bn: 'সঠিক বিশেষজ্ঞ' },
  RELATED_SPECIALTY: { en: 'Related specialty', bn: 'সংশ্লিষ্ট বিশেষজ্ঞ' },
  SPEAKS_YOUR_LANGUAGE: { en: 'Speaks your language', bn: 'আপনার ভাষায় কথা বলেন' },
  AVAILABLE_TODAY: { en: 'Available today', bn: 'আজই পাওয়া যাবে' },
  AVAILABLE_THIS_WEEK: { en: 'Available this week', bn: 'এই সপ্তাহে পাওয়া যাবে' },
  HIGHLY_RATED: { en: 'Highly rated', bn: 'ভালো রেটিং' },
  EXPERIENCED: { en: 'Experienced', bn: 'অভিজ্ঞ' },
  WITHIN_BUDGET: { en: 'Within your budget', bn: 'আপনার বাজেটের মধ্যে' },
};

export async function matchDoctors(req: MatchRequest): Promise<MatchResponse> {
  const symptoms = req.need?.trim();
  if (!req.specialtySlug && (!symptoms || symptoms.length < 5)) {
    throw new Error('Describe what you need help with (a few words), or pick a specialty.');
  }
  const r = await apiRequest<ApiMatch>('POST', '/ai/doctor-match', {
    ...(req.specialtySlug ? { specialtyIds: [req.specialtySlug] } : { symptoms }),
    ...(req.language ? { language: LANG[req.language] } : {}),
    ...(req.maxFee !== undefined ? { maxFee: req.maxFee } : {}),
    ...(req.district ? { city: req.district } : {}),
    limit: 10,
  });
  if (r.triage && r.triage.kind !== 'triage') {
    return {
      specialty: null,
      results: [],
      emergency:
        r.triage.kind === 'emergency' ? emergencyOf(r.triage.message, r.triage.emergency?.callNumber ?? '999') : null,
    };
  }
  let specialty: MatchResponse['specialty'] = null;
  if (req.specialtySlug) {
    const found = (await specialties().catch(() => [])).find((s) => s.slug === req.specialtySlug);
    if (found) specialty = { ...found, source: 'REQUEST' };
  } else if (r.triage?.specialties[0]) {
    specialty = { ...toSpecialty(r.triage.specialties[0]), source: 'AI' };
  }
  const results: MatchedDoctor[] = r.doctors
    .filter((m) => !req.type || m.doctor.sessionTypes.includes(req.type))
    .map((m) => {
      const clinic = m.doctor.clinics[0];
      return {
        doctorId: m.doctor.id,
        name: m.doctor.fullName,
        specialties: m.doctor.specialties.map(toSpecialty),
        hospital: clinic?.name ?? null,
        district: clinic?.city ?? null,
        consultationFee: Number(m.doctor.consultationFee ?? 0),
        offersOnline: m.doctor.sessionTypes.includes('ONLINE'),
        offersInPerson: m.doctor.sessionTypes.includes('IN_PERSON'),
        rating: { average: m.rating.average ?? 0, count: m.rating.count },
        nextAvailableAt: m.nextAvailable ? String(m.nextAvailable.startsAt) : null,
        whySuggested: m.reasons.map((x) => REASON[x]).filter((x): x is Localized => !!x),
      };
    });
  return { specialty, results, emergency: null };
}

/* ---- after-visit summary (doctor-reviewed, published) ---- */

type ApiVisitSummary = {
  id: string;
  appointmentId: string;
  language: 'BN' | 'EN';
  doctor: { fullName: string };
  overview: string;
  diagnosis: string;
  advice: string[];
  followUp: string;
  warningSigns: string[];
  medicines: {
    name: string;
    strength: string | null;
    dose: { text: string; asWritten: { duration: string | null; instructions: string | null } };
  }[];
  publishedAt: string | null;
  disclaimer: string;
};

export async function afterVisitSummary(appointmentId: string): Promise<AfterVisitSummary> {
  const s = await apiRequest<ApiVisitSummary>('GET', `/appointments/${enc(appointmentId)}/visit-summary`);
  return {
    id: s.id,
    appointmentId: s.appointmentId,
    language: s.language === 'BN' ? 'bn' : 'en',
    status: 'RELEASED',
    content: {
      overview: [s.overview, s.diagnosis ? `Diagnosis: ${s.diagnosis}` : ''].filter(Boolean).join('\n\n'),
      medicines: s.medicines.map((m) => ({
        name: [m.name, m.strength].filter(Boolean).join(' '),
        howToTake: m.dose.text,
        duration: m.dose.asWritten.duration ?? '',
        notes: m.dose.asWritten.instructions ?? '',
      })),
      testsToDo: [],
      followUp: s.followUp,
      warningSigns: s.warningSigns,
      otherAdvice: s.advice,
    },
    releasedAt: s.publishedAt ?? '',
    label: {
      en: `Written with AI help and checked by ${s.doctor.fullName}`,
      bn: `AI-এর সাহায্যে লেখা, ${s.doctor.fullName} যাচাই করেছেন`,
    },
    disclaimer: both(s.disclaimer),
  };
}

/* ---- reviews ---- */

type ApiReview = { id: string; appointmentId: string; rating: number; comment: string | null; status: string; createdAt: string };
const REVIEW_STATUS: Record<string, MyReview['status']> = { PUBLISHED: 'PUBLISHED', PENDING_MODERATION: 'PENDING' };
const toReview = (r: ApiReview): MyReview => ({ ...r, status: REVIEW_STATUS[r.status] ?? 'HIDDEN' });

export const myReview = async (appointmentId: string) =>
  toReview(await apiRequest<ApiReview>('GET', `/appointments/${enc(appointmentId)}/review`));

export async function createReview(req: CreateReviewRequest): Promise<CreateReviewResponse> {
  const r = await apiRequest<ApiReview & { message: string }>('POST', `/appointments/${enc(req.appointmentId)}/review`, {
    rating: req.rating,
    ...(req.comment ? { comment: req.comment } : {}),
  });
  return { review: toReview(r), message: both(r.message) };
}

/* ---- pre-visit form (real API only: reason first, then a few questions) ---- */

export type ServerIntakeQuestion = { id: string; text: string; kind: 'TEXT' | 'YES_NO' | 'SCALE_1_10' };
export type ServerIntake = {
  id: string;
  status: 'QUESTIONS_READY' | 'SUBMITTED';
  chiefComplaint: string;
  details: string | null;
  questions: ServerIntakeQuestion[];
  answers: { questionId: string; question: string; answer: string }[];
  submittedAt: string | null;
  emergency?: { callNumber: string; message: string };
};

export const serverIntake = {
  /** null when not started yet */
  get: (appointmentId: string) =>
    apiRequest<ServerIntake>('GET', `/appointments/${enc(appointmentId)}/intake`).catch((err: unknown) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }),
  start: (appointmentId: string, chiefComplaint: string, details?: string) =>
    apiRequest<ServerIntake>('POST', `/appointments/${enc(appointmentId)}/intake`, { chiefComplaint, ...(details ? { details } : {}) }),
  submit: (appointmentId: string, answers: { questionId: string; answer: string }[]) =>
    apiRequest<ServerIntake>('POST', `/appointments/${enc(appointmentId)}/intake/answers`, { answers }),
};

export const intakeEmergency = (e: { callNumber: string; message: string }): EmergencyGuidance => emergencyOf(e.message, e.callNumber);
