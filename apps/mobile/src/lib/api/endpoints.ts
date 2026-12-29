/**
 * One function per backend endpoint (readme §4.8–4.15). Uses the demo
 * implementations in ./mock until EXPO_PUBLIC_API_URL is set.
 */
import { apiRequest, USE_MOCK_API } from './client';
import * as mock from './mock';
import type {
  AfterVisitSummary,
  CreateReviewRequest,
  CreateReviewResponse,
  CreateTicketRequest,
  DrugCheckRequest,
  DrugCheckResponse,
  IntakeAnswers,
  IntakeForm,
  IntakeQuestionsResponse,
  MatchRequest,
  MatchResponse,
  MedicineGuideResponse,
  MedicineSearchResponse,
  MyReview,
  Paginated,
  PaymentStart,
  Specialty,
  SupportTicket,
  SupportTicketDetail,
  SubmitIntakeResponse,
  TriageRequest,
  TriageResponse,
  VideoJoin,
  VideoState,
} from './types';

const enc = encodeURIComponent;

export const api = {
  specialties: (): Promise<Specialty[]> => (USE_MOCK_API ? mock.getSpecialties() : apiRequest('GET', '/specialties')),

  // 4.8
  triage: (body: TriageRequest): Promise<TriageResponse> =>
    USE_MOCK_API ? mock.triage(body) : apiRequest('POST', '/ai/triage', body),

  // 4.9
  drugCheck: (body: DrugCheckRequest): Promise<DrugCheckResponse> =>
    USE_MOCK_API ? mock.drugCheck(body) : apiRequest('POST', '/ai/drug-check', body),

  // 4.10
  searchMedicines: (q: string): Promise<MedicineSearchResponse> =>
    USE_MOCK_API ? mock.searchMedicines(q) : apiRequest('GET', `/medicines/search?q=${enc(q)}`),
  medicineGuide: (genericId: string, lang: 'bn' | 'en'): Promise<MedicineGuideResponse> =>
    USE_MOCK_API ? mock.medicineGuide(genericId, lang) : apiRequest('GET', `/medicines/${enc(genericId)}/guide?lang=${lang}`),

  // 4.11
  intakeQuestions: (appointmentId: string): Promise<IntakeQuestionsResponse> =>
    USE_MOCK_API ? mock.getIntakeQuestions(appointmentId) : apiRequest('GET', `/appointments/${enc(appointmentId)}/intake/questions`),
  intake: (appointmentId: string): Promise<IntakeForm> =>
    USE_MOCK_API ? mock.getIntake(appointmentId) : apiRequest('GET', `/appointments/${enc(appointmentId)}/intake`),
  saveIntake: (appointmentId: string, answers: IntakeAnswers): Promise<IntakeForm> =>
    USE_MOCK_API ? mock.saveIntake(appointmentId, answers) : apiRequest('PUT', `/appointments/${enc(appointmentId)}/intake`, { answers }),
  submitIntake: (appointmentId: string): Promise<SubmitIntakeResponse> =>
    USE_MOCK_API ? mock.submitIntake(appointmentId) : apiRequest('POST', `/appointments/${enc(appointmentId)}/intake/submit`),

  // 4.12
  afterVisitSummary: (appointmentId: string, lang: 'bn' | 'en'): Promise<AfterVisitSummary> =>
    USE_MOCK_API
      ? mock.getAfterVisitSummary(appointmentId, lang)
      : apiRequest('GET', `/appointments/${enc(appointmentId)}/after-visit-summary?lang=${lang}`),

  // 4.13
  matchDoctors: (body: MatchRequest): Promise<MatchResponse> =>
    USE_MOCK_API ? mock.matchDoctors(body) : apiRequest('POST', '/doctors/match', body),

  // 4.15
  myReview: (appointmentId: string): Promise<MyReview> =>
    USE_MOCK_API ? mock.getMyReview(appointmentId) : apiRequest('GET', `/appointments/${enc(appointmentId)}/review`),
  createReview: (body: CreateReviewRequest): Promise<CreateReviewResponse> =>
    USE_MOCK_API ? mock.createReview(body) : apiRequest('POST', '/reviews', body),

  // Support tickets: same paths and shapes as the backend
  myTickets: (): Promise<Paginated<SupportTicket>> =>
    USE_MOCK_API ? mock.listTickets() : apiRequest('GET', '/support/tickets?pageSize=50'),
  ticket: (id: string): Promise<SupportTicketDetail> =>
    USE_MOCK_API ? mock.getTicket(id) : apiRequest('GET', `/support/tickets/${enc(id)}`),
  createTicket: (body: CreateTicketRequest): Promise<SupportTicket> =>
    USE_MOCK_API ? mock.createTicket(body) : apiRequest('POST', '/support/tickets', body),
  replyToTicket: (id: string, body: string): Promise<SupportTicketDetail> =>
    USE_MOCK_API ? mock.replyToTicket(id, body) : apiRequest('POST', `/support/tickets/${enc(id)}/messages`, { body }),

  // video visits
  videoState: (appointmentId: string): Promise<VideoState> =>
    USE_MOCK_API ? mock.getVideo(appointmentId) : apiRequest('GET', `/appointments/${enc(appointmentId)}/video`),
  /** the link, once the doctor has opened the call */
  joinVideo: (appointmentId: string): Promise<VideoJoin> =>
    USE_MOCK_API ? mock.joinVideo(appointmentId) : apiRequest('POST', `/appointments/${enc(appointmentId)}/video/join`),
  setVideoEmail: (appointmentId: string, email: string): Promise<VideoState> =>
    USE_MOCK_API ? mock.setVideoEmail(appointmentId, email) : apiRequest('PUT', `/appointments/${enc(appointmentId)}/video/email`, { email }),

  // online visit payments
  /** a fresh SSLCommerz page for an unpaid online booking (demo: no page, the app shows its own demo sheet) */
  startPayment: (appointmentId: string): Promise<PaymentStart> =>
    USE_MOCK_API ? mock.startPayment(appointmentId) : apiRequest('POST', `/appointments/${enc(appointmentId)}/payment`),
};
