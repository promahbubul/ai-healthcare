/**
 * Doctor-side endpoints. Paths and bodies are the backend's
 * (ai-healthcare-backend src/modules/doctors, appointments, prescriptions,
 * ai-tools). Uses the demo server in ./practice-mock until EXPO_PUBLIC_API_URL is set.
 */
import { apiRequest, USE_MOCK_API } from './client';
import * as mock from './practice-mock';
import type {
  ApplyRequest,
  CredentialDocument,
  CredentialMime,
  DocumentKind,
  UploadedDocument,
  AppointmentScope,
  Availability,
  CompleteRequest,
  CreateTimeOffRequest,
  DoctorAppointment,
  DoctorIntake,
  MyDoctorProfile,
  MyPatient,
  PatientChart,
  Prescription,
  PrescriptionBody,
  SetAvailabilityRequest,
  SpecialtyRef,
  StartCredentialUploadResponse,
  TimeOff,
  UpdateDoctorRequest,
  UpdateSummaryRequest,
  VisitSummary,
  VideoState,
} from './practice-types';
import { DOCUMENT_PATH } from './practice-types';
import type { Paginated } from './types';

const enc = encodeURIComponent;
const real = !USE_MOCK_API;

export const practiceApi = {
  // profile & verification
  me: (): Promise<MyDoctorProfile> => (real ? apiRequest('GET', '/doctors/me') : mock.getMyProfile()),
  updateMe: (body: UpdateDoctorRequest): Promise<MyDoctorProfile> =>
    real ? apiRequest('PATCH', '/doctors/me', body) : mock.updateMyProfile(body),
  apply: (body: ApplyRequest): Promise<MyDoctorProfile> => (real ? apiRequest('POST', '/doctors/apply', body) : mock.apply(body)),
  /** Step 1 of the certificate upload: only while the application is PENDING. */
  startCredentialUpload: (body: { mimeType: CredentialMime; sizeBytes: number }): Promise<StartCredentialUploadResponse> =>
    real ? apiRequest('POST', '/doctors/me/credential-document', body) : mock.startCredentialUpload(body),
  /** Step 3, after the file is in storage: the server checks the file. */
  completeCredentialUpload: (): Promise<CredentialDocument> =>
    real ? apiRequest('POST', '/doctors/me/credential-document/complete') : mock.completeCredentialUpload(),
  // any paper of the application: BMDC certificate, NID front/back, specialist degree
  startDocumentUpload: (kind: DocumentKind, body: { mimeType: CredentialMime; sizeBytes: number }): Promise<StartCredentialUploadResponse> =>
    real ? apiRequest('POST', `/doctors/me/documents/${DOCUMENT_PATH[kind]}`, body) : mock.startDocumentUpload(kind, body),
  completeDocumentUpload: (kind: DocumentKind): Promise<UploadedDocument> =>
    real ? apiRequest('POST', `/doctors/me/documents/${DOCUMENT_PATH[kind]}/complete`) : mock.completeDocumentUpload(kind),
  specialties: (): Promise<SpecialtyRef[]> =>
    real ? apiRequest('GET', '/specialties') : Promise.resolve(mock.SPECIALTIES.map((s) => ({ ...s }))),

  // schedule
  availability: (): Promise<Availability> => (real ? apiRequest('GET', '/doctors/me/availability') : mock.getAvailability()),
  setAvailability: (body: SetAvailabilityRequest): Promise<Availability> =>
    real ? apiRequest('PUT', '/doctors/me/availability', body) : mock.setAvailability(body),
  timeOff: (): Promise<TimeOff[]> => (real ? apiRequest('GET', '/doctors/me/time-off') : mock.listTimeOff()),
  addTimeOff: (body: CreateTimeOffRequest): Promise<TimeOff> =>
    real ? apiRequest('POST', '/doctors/me/time-off', body) : mock.addTimeOff(body),
  removeTimeOff: (id: string): Promise<void> =>
    real ? apiRequest('DELETE', `/doctors/me/time-off/${enc(id)}`) : mock.removeTimeOff(id),

  // video visits (Google Meet)
  videoState: (appointmentId: string): Promise<VideoState> =>
    real ? apiRequest('GET', `/appointments/${enc(appointmentId)}/video`) : mock.getVideo(appointmentId),
  /** the Meet link the doctor made; the patient is notified */
  setVideoLink: (appointmentId: string, joinUrl: string): Promise<VideoState> =>
    real ? apiRequest('PUT', `/appointments/${enc(appointmentId)}/video/link`, { joinUrl }) : mock.setVideoLink(appointmentId, joinUrl),

  // appointments
  appointments: (q: { date?: string; scope?: AppointmentScope } = {}): Promise<Paginated<DoctorAppointment>> =>
    real
      ? apiRequest('GET', `/doctors/me/appointments?pageSize=100${q.date ? `&date=${q.date}` : ''}${q.scope ? `&scope=${q.scope}` : ''}`)
      : mock.listAppointments(q),
  appointment: (id: string): Promise<DoctorAppointment> =>
    real ? apiRequest('GET', `/appointments/${enc(id)}`) : mock.getAppointment(id),
  confirm: (id: string): Promise<DoctorAppointment> =>
    real ? apiRequest('POST', `/appointments/${enc(id)}/confirm`) : mock.actOn(id, 'confirm'),
  checkIn: (id: string): Promise<DoctorAppointment> =>
    real ? apiRequest('POST', `/appointments/${enc(id)}/check-in`) : mock.actOn(id, 'checkIn'),
  start: (id: string): Promise<DoctorAppointment> =>
    real ? apiRequest('POST', `/appointments/${enc(id)}/start`) : mock.actOn(id, 'start'),
  noShow: (id: string): Promise<DoctorAppointment> =>
    real ? apiRequest('POST', `/appointments/${enc(id)}/no-show`) : mock.actOn(id, 'noShow'),
  complete: (id: string, body: CompleteRequest = {}): Promise<DoctorAppointment> =>
    real ? apiRequest('POST', `/appointments/${enc(id)}/complete`, body) : mock.complete(id, body),
  cancel: (id: string, reason?: string): Promise<DoctorAppointment> =>
    real ? apiRequest('POST', `/appointments/${enc(id)}/cancel`, reason ? { reason } : {}) : mock.cancel(id, reason),
  addNote: (id: string, note: string): Promise<DoctorAppointment> =>
    real ? apiRequest('POST', `/appointments/${enc(id)}/notes`, { note }) : mock.addNote(id, note),
  intake: (id: string): Promise<DoctorIntake> =>
    real ? apiRequest('GET', `/appointments/${enc(id)}/intake`) : mock.getIntake(id),

  // prescriptions
  prescription: (id: string): Promise<Prescription> =>
    real ? apiRequest('GET', `/prescriptions/${enc(id)}`) : mock.getPrescription(id),
  createPrescription: (appointmentId: string, body: PrescriptionBody): Promise<Prescription> =>
    real ? apiRequest('POST', `/appointments/${enc(appointmentId)}/prescriptions`, body) : mock.createPrescription(appointmentId, body),
  updatePrescription: (id: string, body: PrescriptionBody): Promise<Prescription> =>
    real ? apiRequest('PUT', `/prescriptions/${enc(id)}`, body) : mock.updatePrescription(id, body),
  issuePrescription: (id: string): Promise<Prescription> =>
    real ? apiRequest('POST', `/prescriptions/${enc(id)}/issue`) : mock.issuePrescription(id),
  cancelPrescription: (id: string, reason?: string): Promise<Prescription> =>
    real ? apiRequest('POST', `/prescriptions/${enc(id)}/cancel`, reason ? { reason } : {}) : mock.cancelPrescription(id, reason),

  // after-visit summary
  summary: (appointmentId: string): Promise<VisitSummary> =>
    real ? apiRequest('GET', `/appointments/${enc(appointmentId)}/visit-summary`) : mock.getSummary(appointmentId),
  generateSummary: (appointmentId: string, language: 'bn' | 'en'): Promise<VisitSummary> =>
    real
      ? apiRequest('POST', `/appointments/${enc(appointmentId)}/visit-summary/generate`, { language })
      : mock.generateSummary(appointmentId, language),
  updateSummary: (appointmentId: string, patch: UpdateSummaryRequest): Promise<VisitSummary> =>
    real ? apiRequest('PATCH', `/appointments/${enc(appointmentId)}/visit-summary`, patch) : mock.updateSummary(appointmentId, patch),
  publishSummary: (appointmentId: string): Promise<VisitSummary> =>
    real ? apiRequest('POST', `/appointments/${enc(appointmentId)}/visit-summary/publish`) : mock.publishSummary(appointmentId),

  // patients (new backend endpoints)
  patients: (q?: string): Promise<Paginated<MyPatient>> =>
    real ? apiRequest('GET', `/doctors/me/patients?pageSize=100${q ? `&q=${enc(q)}` : ''}`) : mock.listPatients(q),
  patientChart: (patientId: string): Promise<PatientChart> =>
    real ? apiRequest('GET', `/doctors/me/patients/${enc(patientId)}`) : mock.getPatientChart(patientId),
};
