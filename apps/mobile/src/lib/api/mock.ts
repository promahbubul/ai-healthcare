/**
 * Demo implementations of the AI feature endpoints, used while
 * EXPO_PUBLIC_API_URL is not set. Same shapes as the real API (./types).
 *
 * ⚠️ DEMO DATA ONLY: the drug and medicine content below is a tiny sample to
 * exercise the UI. It is not a clinical reference.
 */
import {
  appointmentsStore,
  dhakaDay,
  findSession,
  MINUTES_PER_SERIAL,
  nextOpenSessions,
  visitEndsAt,
  type Appointment,
} from '@/lib/appointments-store';
import { currentMedicalInfo, currentMedications } from '@/lib/auth-store';
import { doctors } from '@/lib/mock-data';
import { detectEmergency } from '@/lib/red-flags';

import { ApiError } from './client';
import type {
  AfterVisitSummary,
  CreateReviewRequest,
  CreateReviewResponse,
  CreateTicketRequest,
  DrugCheckRequest,
  DrugCheckResponse,
  DrugFinding,
  IntakeAnswers,
  IntakeForm,
  IntakeQuestion,
  IntakeQuestionsResponse,
  Localized,
  MatchRequest,
  MatchResponse,
  MedicineGuideResponse,
  MedicineSearchResponse,
  MyReview,
  Paginated,
  Specialty,
  SupportTicket,
  SupportTicketDetail,
  SubmitIntakeResponse,
  TriageRequest,
  TriageResponse,
  Urgency,
  VideoJoin,
  VideoState,
  VideoQueue,
  PaymentStart,
} from './types';

const wait = (ms = 700) => new Promise((r) => setTimeout(r, ms));
const notFound = (what: string) => new ApiError(404, 'NOT_FOUND', `${what} not found`);

const DISCLAIMER: Localized = {
  bn: 'এটি সাধারণ তথ্য, ডাক্তারের পরামর্শের বিকল্প নয়। জরুরি অবস্থায় ৯৯৯-এ কল করুন বা নিকটস্থ হাসপাতালে যান।',
  en: "This is general information, not a substitute for a doctor's advice. In an emergency call 999 or go to the nearest hospital.",
};

// ───────── specialties ─────────

export const SPECIALTIES: Specialty[] = [
  { slug: 'medicine', nameEn: 'General medicine', nameBn: 'মেডিসিন' },
  { slug: 'cardiology', nameEn: 'Cardiology', nameBn: 'হৃদরোগ' },
  { slug: 'paediatrics', nameEn: 'Pediatrics', nameBn: 'শিশু রোগ' },
  { slug: 'obstetrics-gynaecology', nameEn: 'Gynecology', nameBn: 'স্ত্রী ও প্রসূতি রোগ' },
  { slug: 'dermatology', nameEn: 'Dermatology', nameBn: 'চর্ম রোগ' },
  { slug: 'ent', nameEn: 'ENT', nameBn: 'নাক, কান ও গলা' },
];

/** mock-data doctors use display names; map them to slugs */
const slugOfDoctorSpecialty: Record<string, string> = {
  'General medicine': 'medicine',
  Cardiology: 'cardiology',
  Pediatrics: 'paediatrics',
  Gynecology: 'obstetrics-gynaecology',
  Dermatology: 'dermatology',
  ENT: 'ent',
};

export async function getSpecialties() {
  await wait(200);
  return SPECIALTIES;
}

// ───────── 4.8 triage ─────────

const KEYWORDS: [string, string[]][] = [
  ['paediatrics', ['child', 'baby', 'son', 'daughter', 'baccha', 'bachcha', 'শিশু', 'বাচ্চা', 'ছেলে', 'মেয়ে']],
  ['obstetrics-gynaecology', ['pregnan', 'period', 'menstrual', 'masik', 'মাসিক', 'গর্ভ']],
  ['dermatology', ['skin', 'rash', 'itch', 'acne', 'chulkani', 'চুলকানি', 'চামড়া', 'ব্রণ']],
  ['ent', ['ear', 'nose', 'throat', 'tonsil', 'kan', 'gola', 'কান', 'গলা', 'নাক']],
  ['cardiology', ['heart', 'palpitation', 'blood pressure', 'bp ', 'বুক ধড়ফড়', 'প্রেশার']],
];

export async function triage(input: TriageRequest): Promise<TriageResponse> {
  await wait(1200);
  const texts = [input.symptoms, ...(input.followUpAnswers?.map((a) => a.answer) ?? [])];
  const emergency = detectEmergency(texts);
  const base = { sessionId: `tri_${Date.now().toString(36)}`, disclaimer: DISCLAIMER };
  if (emergency) {
    return { ...base, source: 'RULES', urgency: 'EMERGENCY', emergency, needsMoreInfo: false, clarifyingQuestions: [], specialty: null, reason: null, warningSigns: [] };
  }

  const text = texts.join(' ').toLowerCase();
  const slug = KEYWORDS.find(([, words]) => words.some((w) => text.includes(w)))?.[0] ?? 'medicine';
  const specialty = SPECIALTIES.find((s) => s.slug === slug)!;
  const urgency: Urgency =
    (input.severity ?? 0) >= 8 ? 'WITHIN_24_HOURS' : (input.durationDays ?? 0) > 14 ? 'WITHIN_A_WEEK' : 'ROUTINE';
  const needsMoreInfo = input.symptoms.trim().length < 25 && !input.followUpAnswers?.length;

  return {
    ...base,
    source: 'AI',
    urgency,
    emergency: null,
    needsMoreInfo,
    clarifyingQuestions: needsMoreInfo
      ? [
          { bn: 'সমস্যাটি ঠিক কোথায় এবং কেমন লাগছে?', en: 'Where exactly is the problem and how does it feel?' },
          { bn: 'জ্বর, বমি বা অন্য কোনো সমস্যা আছে?', en: 'Do you also have fever, vomiting or anything else?' },
        ]
      : [],
    specialty,
    reason: {
      bn: `আপনার বর্ণনা অনুযায়ী একজন ${specialty.nameBn} বিশেষজ্ঞ দেখানো ভালো হবে। (ডেমো ফলাফল)`,
      en: `Based on what you described, a ${specialty.nameEn} doctor is a good first choice. (Demo result)`,
    },
    warningSigns: [
      { bn: 'শ্বাসকষ্ট বা বুকে ব্যথা শুরু হলে', en: 'Difficulty breathing or chest pain' },
      { bn: 'হঠাৎ অজ্ঞান হয়ে গেলে বা খুব দুর্বল লাগলে', en: 'Fainting or sudden severe weakness' },
    ],
  };
}

// ───────── 4.9 drug check / 4.10 medicine guide: demo drug data ─────────

type Generic = { id: string; name: string; drugClass: string | null };
const GENERICS: Generic[] = [
  { id: 'g-paracetamol', name: 'Paracetamol', drugClass: 'Analgesic' },
  { id: 'g-omeprazole', name: 'Omeprazole', drugClass: 'Proton pump inhibitor' },
  { id: 'g-aspirin', name: 'Aspirin', drugClass: 'NSAID' },
  { id: 'g-warfarin', name: 'Warfarin', drugClass: 'Anticoagulant' },
  { id: 'g-amoxicillin', name: 'Amoxicillin', drugClass: 'Penicillin' },
  { id: 'g-metformin', name: 'Metformin', drugClass: 'Biguanide' },
  { id: 'g-amlodipine', name: 'Amlodipine', drugClass: 'Calcium channel blocker' },
  { id: 'g-atorvastatin', name: 'Atorvastatin', drugClass: 'Statin' },
];
const BRANDS = [
  { id: 'b-napa', brandName: 'Napa', strength: '500 mg', dosageForm: 'Tablet', manufacturer: 'Beximco', genericId: 'g-paracetamol' },
  { id: 'b-ace', brandName: 'Ace', strength: '500 mg', dosageForm: 'Tablet', manufacturer: 'Square', genericId: 'g-paracetamol' },
  { id: 'b-seclo', brandName: 'Seclo', strength: '20 mg', dosageForm: 'Capsule', manufacturer: 'Square', genericId: 'g-omeprazole' },
  { id: 'b-losectil', brandName: 'Losectil', strength: '20 mg', dosageForm: 'Capsule', manufacturer: 'Eskayef', genericId: 'g-omeprazole' },
  { id: 'b-ecosprin', brandName: 'Ecosprin', strength: '75 mg', dosageForm: 'Tablet', manufacturer: 'ACI', genericId: 'g-aspirin' },
  { id: 'b-moxacil', brandName: 'Moxacil', strength: '500 mg', dosageForm: 'Capsule', manufacturer: 'Square', genericId: 'g-amoxicillin' },
];
const INTERACTIONS = [
  {
    id: 'ix1',
    a: 'g-aspirin',
    b: 'g-warfarin',
    severity: 'MAJOR' as const,
    description: 'Taking these together increases the risk of bleeding.',
  },
];
/** allergies saved in the patient's medical info */
const patientAllergies = () => currentMedicalInfo().allergies;
const DEMO_SOURCE = 'Demo data, not for clinical use';

const cleanName = (n: string) =>
  n.replace(/\d+(\.\d+)?\s*(mg|mcg|g|ml)\b/gi, '').replace(/\b(tab|tablet|cap|capsule|syrup)\b\.?/gi, '').trim().toLowerCase();

function resolve(input: string) {
  const name = cleanName(input);
  const brand = BRANDS.find((b) => b.brandName.toLowerCase() === name);
  const generic = GENERICS.find((g) => g.id === brand?.genericId) ?? GENERICS.find((g) => g.name.toLowerCase() === name);
  return generic ? { input, generic, brand: brand?.brandName ?? null } : null;
}

export async function drugCheck(req: DrugCheckRequest): Promise<DrugCheckResponse> {
  await wait(1000);
  const names = [...new Set([...req.medicines, ...(req.includeMyMedications ? currentMedications().map((m) => m.name) : [])])];
  const resolved = names.map((n) => ({ n, r: resolve(n) }));
  const ok = resolved.flatMap(({ r }) => (r ? [r] : []));
  const couldNotCheck = resolved.filter(({ r }) => !r).map(({ n }) => n);
  const findings: DrugFinding[] = [];

  for (const ix of INTERACTIONS) {
    const a = ok.filter((r) => r.generic.id === ix.a);
    const b = ok.filter((r) => r.generic.id === ix.b);
    if (a.length && b.length) {
      findings.push({ id: ix.id, type: 'INTERACTION', severity: ix.severity, medicines: [...a, ...b].map((r) => r.input), description: ix.description, source: DEMO_SOURCE, explanation: null });
    }
  }
  const byGeneric = new Map<string, typeof ok>();
  ok.forEach((r) => byGeneric.set(r.generic.id, [...(byGeneric.get(r.generic.id) ?? []), r]));
  byGeneric.forEach((list, id) => {
    if (list.length > 1) {
      findings.push({ id: `dup-${id}`, type: 'DUPLICATE', severity: 'MAJOR', medicines: list.map((r) => r.input), description: `These contain the same ingredient (${list[0].generic.name}). Taking them together can mean a double dose.`, source: 'Brand–generic mapping', explanation: null });
    }
  });
  for (const allergen of patientAllergies()) {
    for (const r of ok) {
      if ([r.generic.name, r.generic.drugClass].some((x) => x?.toLowerCase().includes(allergen.toLowerCase()))) {
        findings.push({ id: `al-${r.generic.id}`, type: 'ALLERGY', severity: 'CONTRAINDICATED', medicines: [r.input], description: `Your profile lists an allergy to "${allergen}". ${r.input} contains ${r.generic.name} (${r.generic.drugClass}).`, source: 'Patient allergy record', explanation: null });
      }
    }
  }

  const order = { CONTRAINDICATED: 4, MAJOR: 3, MODERATE: 2, MINOR: 1 };
  findings.sort((x, y) => order[y.severity] - order[x.severity]);
  if (req.explain) {
    for (const f of findings) {
      f.explanation =
        req.language === 'bn'
          ? f.type === 'ALLERGY'
            ? 'আপনার এই ওষুধে এলার্জি থাকতে পারে। খাওয়ার আগে অবশ্যই ডাক্তারকে জানান।'
            : f.type === 'DUPLICATE'
              ? 'দুটি ওষুধে একই উপাদান আছে, একসাথে খেলে মাত্রা বেশি হয়ে যেতে পারে।'
              : 'এই ওষুধগুলো একসাথে খেলে রক্তপাতের ঝুঁকি বাড়ে। ডাক্তারের সাথে কথা বলুন।'
          : f.type === 'ALLERGY'
            ? 'You may be allergic to this medicine. Tell your doctor before taking it.'
            : f.type === 'DUPLICATE'
              ? 'Both medicines have the same ingredient, so taking both can mean too much of it.'
              : 'Together these raise the chance of bleeding. Talk to your doctor.';
    }
  }

  return {
    checked: ok.map((r) => ({ input: r.input, genericName: r.generic.name, brand: r.brand })),
    couldNotCheck,
    findings,
    noIssuesFound: findings.length === 0 && couldNotCheck.length === 0,
    summary: null,
    advice: {
      bn: 'কোনো ওষুধ বন্ধ বা পরিবর্তন করার আগে অবশ্যই আপনার ডাক্তার বা ফার্মাসিস্টের সাথে কথা বলুন।',
      en: 'Always talk to your doctor or pharmacist before stopping or changing any medicine.',
    },
    disclaimer: DISCLAIMER,
  };
}

export async function searchMedicines(q: string): Promise<MedicineSearchResponse> {
  await wait(300);
  const s = q.trim().toLowerCase();
  const brands = BRANDS.filter((b) => b.brandName.toLowerCase().startsWith(s));
  const genericIds = new Set(brands.map((b) => b.genericId));
  return {
    brands: brands.map((b) => {
      const g = GENERICS.find((x) => x.id === b.genericId)!;
      return { id: b.id, brandName: b.brandName, strength: b.strength, dosageForm: b.dosageForm, manufacturer: b.manufacturer, generic: { id: g.id, name: g.name } };
    }),
    // name matches, plus the generic behind each matched brand (e.g. "napa" → Paracetamol)
    generics: GENERICS.filter((g) => g.name.toLowerCase().startsWith(s) || genericIds.has(g.id)),
  };
}

export async function medicineGuide(genericId: string, language: 'bn' | 'en'): Promise<MedicineGuideResponse> {
  await wait(900);
  const g = GENERICS.find((x) => x.id === genericId);
  if (!g) throw notFound('Medicine');
  const base = {
    generic: g,
    commonBrands: BRANDS.filter((b) => b.genericId === g.id).map(({ genericId: _, ...b }) => b),
    language,
    disclaimer: DISCLAIMER,
  };
  if (g.id !== 'g-paracetamol') {
    return {
      ...base,
      available: false,
      message: {
        bn: 'এই ওষুধের জন্য যাচাই করা তথ্য এখনো আমাদের কাছে নেই। আপনার ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন।',
        en: "We don't have reviewed information for this medicine yet. Please ask your doctor or pharmacist.",
      },
      guide: null,
      source: null,
    };
  }
  const bn = language === 'bn';
  return {
    ...base,
    available: true,
    message: null,
    guide: {
      usedFor: bn ? ['জ্বর কমাতে', 'হালকা থেকে মাঝারি ব্যথায়'] : ['To bring down fever', 'For mild to moderate pain'],
      howToTake: bn
        ? ['প্রেসক্রিপশন বা প্যাকেটে লেখা মাত্রা অনুযায়ী খান', 'নির্দিষ্ট সময়ের আগে আবার খাবেন না']
        : ['Take the dose written on your prescription or the pack', 'Do not take the next dose earlier than directed'],
      commonSideEffects: bn ? ['ঠিক মাত্রায় খেলে সাধারণত পার্শ্বপ্রতিক্রিয়া কম হয়'] : ['Side effects are uncommon at the right dose'],
      seriousWarnings: bn
        ? ['বেশি মাত্রায় খেলে লিভারের ক্ষতি হতে পারে', 'একই উপাদানের অন্য ওষুধ একসাথে খাবেন না']
        : ['Too much can damage the liver', 'Do not take other medicines that contain paracetamol at the same time'],
      doNotTakeIf: bn ? ['লিভারের রোগ থাকলে আগে ডাক্তারকে জিজ্ঞেস করুন'] : ['Ask your doctor first if you have liver disease'],
      storage: bn ? ['শুকনো ও ঠান্ডা জায়গায় রাখুন, শিশুদের নাগালের বাইরে'] : ['Keep in a cool, dry place, out of reach of children'],
      sourceIncomplete: false,
    },
    source: { name: DEMO_SOURCE, reviewedAt: '2026-12-01T00:00:00Z', version: 1 },
  };
}

// ───────── 4.11 intake ─────────

const BASE_QUESTIONS: IntakeQuestion[] = [
  { id: 'chief_complaint', type: 'text', required: true, label: { bn: 'আপনার প্রধান সমস্যা কী?', en: 'What is your main problem?' } },
  { id: 'duration_days', type: 'number', required: true, label: { bn: 'কত দিন ধরে এই সমস্যা?', en: 'For how many days?' } },
  {
    id: 'severity',
    type: 'choice',
    required: false,
    label: { bn: 'কষ্ট কতটা?', en: 'How bad is it?' },
    options: [
      { value: 'mild', label: { bn: 'হালকা', en: 'Mild' } },
      { value: 'moderate', label: { bn: 'মাঝারি', en: 'Moderate' } },
      { value: 'severe', label: { bn: 'তীব্র', en: 'Severe' } },
    ],
  },
  { id: 'current_medicines', type: 'multi', required: false, label: { bn: 'এখন কোন কোন ওষুধ খাচ্ছেন?', en: 'Which medicines are you taking now?' } },
  { id: 'allergies', type: 'multi', required: false, label: { bn: 'কোনো ওষুধ বা খাবারে এলার্জি আছে?', en: 'Any medicine or food allergies?' } },
  { id: 'had_before', type: 'boolean', required: false, label: { bn: 'আগেও কি এই সমস্যা হয়েছিল?', en: 'Have you had this problem before?' } },
  { id: 'questions_for_doctor', type: 'text', required: false, label: { bn: 'ডাক্তারকে কী জিজ্ঞেস করতে চান?', en: 'What do you want to ask the doctor?' } },
];
const CARDIO_QUESTIONS: IntakeQuestion[] = [
  { id: 'bp_known', type: 'text', required: false, label: { bn: 'সাম্প্রতিক রক্তচাপ কত ছিল?', en: 'Your recent blood pressure reading?' } },
  { id: 'chest_on_exertion', type: 'boolean', required: false, label: { bn: 'হাঁটলে বা পরিশ্রমে বুকে অস্বস্তি হয়?', en: 'Chest discomfort on walking or exertion?' } },
];

const intakes = new Map<string, IntakeForm>();

function appointmentOrThrow(id: string) {
  const a = appointmentsStore.get().appointments.find((x) => x.id === id);
  if (!a) throw notFound('Appointment');
  return a;
}

export async function getIntakeQuestions(appointmentId: string): Promise<IntakeQuestionsResponse> {
  await wait(400);
  const a = appointmentOrThrow(appointmentId);
  const doctor = doctors.find((d) => d.id === a.doctorId);
  return {
    questions: [...BASE_QUESTIONS, ...(doctor?.specialty === 'Cardiology' ? CARDIO_QUESTIONS : [])],
    prefill: {
      current_medicines: currentMedications().map((m) => m.name),
      allergies: patientAllergies(),
      ...(a.reason ? { chief_complaint: a.reason } : {}),
    },
  };
}

export async function getIntake(appointmentId: string): Promise<IntakeForm> {
  await wait(300);
  appointmentOrThrow(appointmentId);
  const form = intakes.get(appointmentId);
  if (!form) throw notFound('Intake form');
  return form;
}

export async function saveIntake(appointmentId: string, answers: IntakeAnswers): Promise<IntakeForm> {
  await wait(400);
  appointmentOrThrow(appointmentId);
  const existing = intakes.get(appointmentId);
  if (existing?.status === 'SUBMITTED') throw new ApiError(409, 'CONFLICT', 'Intake already submitted');
  const form: IntakeForm = {
    id: existing?.id ?? `int_${Date.now().toString(36)}`,
    appointmentId,
    status: 'DRAFT',
    answers,
    submittedAt: null,
    updatedAt: new Date().toISOString(),
  };
  intakes.set(appointmentId, form);
  return form;
}

export async function submitIntake(appointmentId: string): Promise<SubmitIntakeResponse> {
  await wait(1200);
  const form = intakes.get(appointmentId);
  if (!form) throw notFound('Intake form');
  if (form.status === 'SUBMITTED') throw new ApiError(409, 'CONFLICT', 'Intake already submitted');
  const missing = BASE_QUESTIONS.filter((q) => q.required && (form.answers[q.id] === undefined || form.answers[q.id] === ''));
  if (missing.length) throw new ApiError(400, 'BAD_REQUEST', 'Please answer the required questions', { missing: missing.map((q) => q.id) });

  const submittedAt = new Date().toISOString();
  intakes.set(appointmentId, { ...form, status: 'SUBMITTED', submittedAt, updatedAt: submittedAt });
  const texts = Object.values(form.answers).flatMap((v) => (Array.isArray(v) ? v : [String(v)]));
  return { id: form.id, status: 'SUBMITTED', submittedAt, emergency: detectEmergency(texts) };
}

// ───────── 4.12 after-visit summary ─────────

export async function getAfterVisitSummary(appointmentId: string, language: 'bn' | 'en'): Promise<AfterVisitSummary> {
  await wait(500);
  const a = appointmentOrThrow(appointmentId);
  // demo: only the seeded past visit has a released summary
  if (a.status !== 'completed' || a.id !== 'apt_demo_past') throw notFound('After-visit summary');
  const bn = language === 'bn';
  return {
    id: 'avs_demo',
    appointmentId,
    language,
    status: 'RELEASED',
    releasedAt: a.startsAt,
    content: {
      overview: bn
        ? 'ডাক্তার আপনার জ্বর ও গলাব্যথা দেখেছেন। বিশ্রাম নিতে এবং নিচের ওষুধগুলো নিয়ম মেনে খেতে বলেছেন।'
        : 'The doctor checked your fever and sore throat, and asked you to rest and take the medicines below as directed.',
      medicines: [
        {
          name: 'Napa 500 mg',
          howToTake: bn ? 'জ্বর ১০০°F-এর বেশি হলে ১টি করে, দিনে সর্বোচ্চ ৩ বার' : '1 tablet when fever is above 100°F, up to 3 times a day',
          duration: bn ? '৫ দিন' : '5 days',
          notes: bn ? 'খাবারের পরে খান' : 'Take after food',
        },
      ],
      testsToDo: bn ? ['CBC (রক্ত পরীক্ষা)'] : ['CBC (blood test)'],
      followUp: bn ? '৭ দিন পর রিপোর্টসহ আবার দেখা করুন' : 'Come back in 7 days with the report',
      warningSigns: bn
        ? ['জ্বর ৩ দিনের বেশি থাকলে', 'শ্বাসকষ্ট হলে']
        : ['Fever lasting more than 3 days', 'Any difficulty breathing'],
      otherAdvice: bn ? ['প্রচুর পানি পান করুন'] : ['Drink plenty of water'],
    },
    label: { bn: 'আপনার ডাক্তারের নোট থেকে তৈরি', en: "Generated from your doctor's note" },
    disclaimer: DISCLAIMER,
  };
}

// ───────── 4.13 matching ─────────

export async function matchDoctors(req: MatchRequest): Promise<MatchResponse> {
  await wait(900);
  let slug = req.specialtySlug ?? null;
  let source: 'REQUEST' | 'AI' = 'REQUEST';
  if (!slug && req.need) {
    const text = req.need.toLowerCase();
    slug = KEYWORDS.find(([, words]) => words.some((w) => text.includes(w)))?.[0] ?? 'medicine';
    source = 'AI';
  }
  const specialty = slug ? SPECIALTIES.find((s) => s.slug === slug) ?? null : null;

  const results = doctors
    .filter((d) => !slug || slugOfDoctorSpecialty[d.specialty] === slug)
    .filter((d) => req.maxFee === undefined || d.fee <= req.maxFee)
    .filter((d) => req.type !== 'ONLINE' || d.video)
    .map((d) => {
      // the next session still taking serials (of the asked type, if any)
      const want = req.type === 'ONLINE' ? 'video' : req.type === 'IN_PERSON' ? 'in_person' : null;
      const next = nextOpenSessions(d.id, 40).find((s) => !want || s.type === want)?.startsAt ?? null;
      const why: Localized[] = [];
      const sp = SPECIALTIES.find((s) => s.slug === slugOfDoctorSpecialty[d.specialty]);
      if (sp) why.push({ bn: sp.nameBn, en: sp.nameEn });
      if (next) {
        const inDays = Math.floor((new Date(next).getTime() - Date.now()) / 86_400_000);
        why.push(inDays < 1 ? { bn: 'আজই সময় আছে', en: 'Available today' } : { bn: `${inDays} দিনের মধ্যে সময় আছে`, en: `Available within ${inDays} days` });
      }
      if (d.reviews >= 5) why.push({ bn: `রেটিং ${d.rating} (${d.reviews} রিভিউ)`, en: `Rated ${d.rating} (${d.reviews} reviews)` });
      if (d.experienceYears >= 10) why.push({ bn: `${d.experienceYears} বছরের অভিজ্ঞতা`, en: `${d.experienceYears} years experience` });
      if (req.language === 'bn' && d.languages.includes('Bangla')) why.push({ bn: 'বাংলায় কথা বলেন', en: 'Speaks Bangla' });
      why.push({ bn: `ফি ৳${d.fee}`, en: `Fee ৳${d.fee}` });
      const score = (next ? 30 : 0) + d.rating * 5 + Math.min(d.experienceYears, 20) * 0.5;
      return {
        score,
        doctor: {
          doctorId: d.id,
          name: d.name,
          specialties: sp ? [sp] : [],
          hospital: d.hospital,
          district: 'Dhaka',
          consultationFee: d.fee,
          offersOnline: d.video,
          offersInPerson: true,
          rating: { average: d.rating, count: d.reviews },
          nextAvailableAt: next,
          whySuggested: why,
        },
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, req.limit ?? 20)
    .map((x) => x.doctor);

  return { specialty: specialty ? { ...specialty, source } : null, results };
}

// ───────── 4.15 reviews ─────────

const reviews = new Map<string, MyReview>();

export async function getMyReview(appointmentId: string): Promise<MyReview> {
  await wait(200);
  const r = reviews.get(appointmentId);
  if (!r) throw notFound('Review');
  return r;
}

export async function createReview(req: CreateReviewRequest): Promise<CreateReviewResponse> {
  await wait(900);
  const a = appointmentOrThrow(req.appointmentId);
  if (a.status !== 'completed') throw new ApiError(403, 'FORBIDDEN', 'You can review only after a completed visit');
  if (reviews.has(req.appointmentId)) throw new ApiError(409, 'CONFLICT', 'You already reviewed this visit');
  // demo moderation: anything with a phone number or a link waits for an admin
  const flagged = !!req.comment && /(\+?88)?01\d{9}|https?:\/\//.test(req.comment);
  const review: MyReview = {
    id: `rev_${Date.now().toString(36)}`,
    appointmentId: req.appointmentId,
    rating: req.rating,
    comment: req.comment?.trim() || null,
    status: flagged ? 'PENDING' : 'PUBLISHED',
    createdAt: new Date().toISOString(),
  };
  reviews.set(req.appointmentId, review);
  return {
    review,
    message: flagged
      ? { bn: 'আপনার রিভিউ যাচাইয়ের পর প্রকাশ করা হবে।', en: 'Your review will be published after a check.' }
      : { bn: 'আপনার রিভিউ প্রকাশিত হয়েছে।', en: 'Your review is published.' },
  };
}

// ───────── Support tickets ─────────

const MAX_OPEN_TICKETS = 10;
const HOUR = 3_600_000;
const ago = (h: number) => new Date(Date.now() - h * HOUR).toISOString();

const tickets: SupportTicketDetail[] = [
  {
    id: 'tk_demo1',
    category: 'PAYMENT',
    subject: 'Charged 800 but the profile says 700',
    body: 'I booked an in-person visit. The doctor profile showed 700 taka but 800 was taken from my bKash.',
    status: 'RESOLVED',
    priority: 'MEDIUM',
    appointmentId: null,
    firstResponseAt: ago(70),
    resolvedAt: ago(70),
    closedAt: null,
    lastActivityAt: ago(70),
    createdAt: ago(74),
    messages: [
      {
        id: 'tm_demo1',
        fromStaff: true,
        body: 'Sorry about that. The video fee is 800 and in-person is 700. We have refunded the 100 taka difference to your bKash.',
        createdAt: ago(70),
      },
    ],
  },
];

const summaryOf = ({ messages: _m, ...t }: SupportTicketDetail): SupportTicket => t;

function ticketOrThrow(id: string) {
  const t = tickets.find((x) => x.id === id);
  if (!t) throw notFound('Ticket');
  return t;
}

export async function listTickets(): Promise<Paginated<SupportTicket>> {
  await wait(400);
  const items = [...tickets].sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt)).map(summaryOf);
  return { items, meta: { page: 1, pageSize: 50, total: items.length, totalPages: 1 } };
}

export async function getTicket(id: string): Promise<SupportTicketDetail> {
  await wait(300);
  return structuredClone(ticketOrThrow(id));
}

export async function createTicket(req: CreateTicketRequest): Promise<SupportTicket> {
  await wait(800);
  const subject = req.subject.trim();
  const body = req.body.trim();
  if (subject.length < 3 || body.length < 10) throw new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed');
  if (tickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length >= MAX_OPEN_TICKETS) {
    throw new ApiError(409, 'TOO_MANY_OPEN_TICKETS', `You already have ${MAX_OPEN_TICKETS} open tickets`);
  }
  if (req.appointmentId) appointmentOrThrow(req.appointmentId);
  const now = new Date().toISOString();
  const t: SupportTicketDetail = {
    id: `tk_${Date.now().toString(36)}`,
    category: req.category,
    subject,
    body,
    status: 'OPEN',
    priority: req.category === 'PRIVACY' ? 'HIGH' : 'MEDIUM',
    appointmentId: req.appointmentId ?? null,
    firstResponseAt: null,
    resolvedAt: null,
    closedAt: null,
    lastActivityAt: now,
    createdAt: now,
    messages: [],
  };
  tickets.push(t);
  return summaryOf(t);
}

export async function replyToTicket(id: string, body: string): Promise<SupportTicketDetail> {
  await wait(500);
  const t = ticketOrThrow(id);
  if (t.status === 'CLOSED') throw new ApiError(409, 'TICKET_CLOSED', 'This ticket is closed. Please open a new one.');
  const now = new Date().toISOString();
  t.messages.push({ id: `tm_${Date.now().toString(36)}`, fromStaff: false, body: body.trim(), createdAt: now });
  t.lastActivityAt = now;
  // replying to a resolved ticket reopens it (same as the backend)
  if (t.status === 'RESOLVED') {
    t.status = 'OPEN';
    t.resolvedAt = null;
  }
  return structuredClone(t);
}

// ───────── Video visits ─────────
// Demo queue: online visits are booked by day and each patient has a serial.
// From the start of the session the doctor sees one patient every 15 minutes
// and sends the link to whoever's turn it is.

function demoQueue(a: Appointment, now: number): VideoQueue {
  const serial = a.serial ?? 1;
  const sessionStart = new Date(a.startsAt).getTime();
  const served = now < sessionStart ? null : Math.floor((now - sessionStart) / (MINUTES_PER_SERIAL * 60_000)) + 1;
  const nowServing = served === null ? null : Math.min(served, serial);
  const session = a.sessionId ? findSession(a.sessionId, dhakaDay(new Date(a.startsAt))) : null;
  const total = Math.max(serial, session?.taken ?? serial);
  return { serial, total, nowServing, ahead: Math.max(0, serial - 1 - Math.max(0, (nowServing ?? 1) - 1)) };
}

function videoAppointment(id: string) {
  const a = appointmentsStore.get().appointments.find((x) => x.id === id);
  if (!a) throw new ApiError(404, 'NOT_FOUND', 'Appointment not found');
  return a;
}

function videoView(id: string): VideoState {
  const a = videoAppointment(id);
  const start = new Date(a.startsAt).getTime();
  const now = Date.now();
  const over = a.status === 'cancelled' || a.status === 'completed' || now >= visitEndsAt(a);
  const queue = a.type === 'video' && !over ? demoQueue(a, now) : null;
  // the doctor has sent this patient the link: it is their turn
  const ready = !!queue && queue.nowServing === queue.serial;
  const blockedBy: VideoState['blockedBy'] =
    a.type !== 'video' ? 'NOT_ONLINE' : over ? 'VISIT_ENDED' : a.status === 'requested' || a.status === 'pending_payment' ? 'NOT_CONFIRMED' : ready ? null : 'CALL_NOT_OPEN';
  return {
    appointmentId: a.id,
    online: a.type === 'video',
    ready,
    opensAt: new Date(Date.parse(`${new Date(start + 6 * 3_600_000).toISOString().slice(0, 10)}T00:00:00+06:00`)).toISOString(),
    blockedBy,
    queue,
    email: a.videoEmail ?? null,
  };
}

export async function getVideo(appointmentId: string): Promise<VideoState> {
  await wait(250);
  return videoView(appointmentId);
}

const BLOCK_MESSAGES: Record<NonNullable<VideoState['blockedBy']>, string> = {
  NOT_ONLINE: 'This is an in-person visit',
  NOT_CONFIRMED: 'The doctor has not confirmed this appointment yet',
  VISIT_ENDED: 'This visit is over',
  TOO_EARLY: 'The call has not opened yet',
  CALL_NOT_OPEN: 'It is not your turn yet. You will get a notification when the doctor calls you.',
};

export async function joinVideo(appointmentId: string): Promise<VideoJoin> {
  await wait(500);
  const v = videoView(appointmentId);
  if (v.blockedBy) throw new ApiError(409, v.blockedBy, BLOCK_MESSAGES[v.blockedBy]);
  return { joinUrl: demoMeetUrl(appointmentId), email: v.email ?? '' };
}

export async function setVideoEmail(appointmentId: string, email: string): Promise<VideoState> {
  await wait(400);
  const a = videoAppointment(appointmentId);
  if (a.type !== 'video') throw new ApiError(409, 'NOT_ONLINE', 'This is an in-person visit');
  if (a.status === 'cancelled' || a.status === 'completed') throw new ApiError(409, 'VISIT_ENDED', 'This visit is over');
  appointmentsStore.setVideoEmail(a.id, email.trim().toLowerCase());
  return videoView(a.id);
}

/** demo: no gateway page; the pay screen shows its own demo sheet and calls appointmentsStore.pay */
export async function startPayment(appointmentId: string): Promise<PaymentStart> {
  await wait(300);
  const a = appointmentsStore.get().appointments.find((x) => x.id === appointmentId);
  if (!a) throw new ApiError(404, 'NOT_FOUND', 'Appointment not found');
  if (a.status !== 'pending_payment') {
    throw new ApiError(409, 'NOT_AWAITING_PAYMENT', a.status === 'cancelled' ? 'This booking was released. Please book again' : 'This visit is already paid');
  }
  const p = a.payment!;
  return {
    id: a.id,
    status: 'PENDING_PAYMENT',
    payment: { status: 'PENDING', amount: p.amount.toFixed(2), currency: 'BDT', method: null, paidAt: null, payUrl: null, payBy: p.payBy ?? null, refund: null },
  };
}

/** a stable, Meet-shaped link per appointment (not a real meeting) */
export function demoMeetUrl(seed: string) {
  let h = 2166136261;
  const letters: string[] = [];
  for (let i = 0; i < 10; i++) {
    for (const c of seed + i) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    letters.push(String.fromCharCode(97 + (h % 26)));
  }
  const code = letters.join('');
  return `https://meet.google.com/${code.slice(0, 3)}-${code.slice(3, 7)}-${code.slice(7)}`;
}
