import { request, USE_MOCK_API } from './client';
import * as live from './live';
import * as mock from './mock';
import * as mm from './mock-modules';
import * as mp from './mock-payments';
import type {
  AddDoctorInput,
  AdminPayment,
  CommissionInfo,
  PaymentSummary,
  AdminRole,
  DocumentKind,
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
  SmsSave,
  SmsSettings,
  SmsTestResult,
  SystemSettings,
  TemplateInput,
  TicketUpdate,
  AdminAppointment,
  AdminUser,
  AuditLog,
  DoctorVerification,
  ModeratedReview,
  ModerateReview,
  Overview,
  SetUserStatus,
  VerifyDecision,
} from './types';

const enc = encodeURIComponent;

/** One function per endpoint; the demo data answers when no API URL is set. */
export const api = {
  commission: (): Promise<CommissionInfo> => (USE_MOCK_API ? mp.getCommission() : request('get', '/admin/payments/commission')),
  setCommission: (percent: number, note?: string): Promise<CommissionInfo> =>
    USE_MOCK_API ? mp.setCommission(percent, note) : request('put', '/admin/payments/commission', { percent, ...(note ? { note } : {}) }),
  // the latest 100 payments; the grid filters and sorts them
  payments: (): Promise<AdminPayment[]> =>
    USE_MOCK_API
      ? mp.getPayments()
      : request<{ items: AdminPayment[] }>('get', '/admin/payments', undefined, { pageSize: 100 }).then((r) => r.items),
  paymentSummary: (from: string, to: string): Promise<PaymentSummary> =>
    USE_MOCK_API ? mp.getPaymentSummary(from, to) : request('get', '/admin/payments/summary', undefined, { from, to }),
  retryRefund: (id: string): Promise<AdminPayment> =>
    USE_MOCK_API ? mp.retryRefund(id) : request('post', `/admin/payments/${enc(id)}/retry-refund`),
  overview: (): Promise<Overview> => (USE_MOCK_API ? mock.getOverview() : request('get', '/admin/overview')),
  users: (): Promise<AdminUser[]> => (USE_MOCK_API ? mock.getUsers() : live.users()),
  setUserStatus: (id: string, body: SetUserStatus): Promise<AdminUser> =>
    USE_MOCK_API ? mock.setUserStatus(id, body) : live.setUserStatus(id, body),
  verifications: (): Promise<DoctorVerification[]> => (USE_MOCK_API ? mock.getVerifications() : live.verifications()),
  verifyDoctor: (id: string, body: VerifyDecision): Promise<DoctorVerification> =>
    USE_MOCK_API ? mock.verifyDoctor(id, body) : live.verifyDoctor(id, body),
  /** a link to open one uploaded paper; null in the demo (papers there carry their own link) */
  paperUrl: (doctorId: string, kind: DocumentKind): Promise<string | null> =>
    USE_MOCK_API ? Promise.resolve(null) : live.paperUrl(doctorId, kind),
  checkCredential: (doctorId: string): Promise<DoctorVerification> =>
    USE_MOCK_API ? Promise.reject(new Error('Connect the API to read certificates with AI')) : live.checkCredential(doctorId),
  addDoctor: (body: AddDoctorInput): Promise<DoctorVerification> =>
    USE_MOCK_API
      ? mock.addDoctor(body)
      : addDoctorToApi({
          fullName: body.fullName,
          phone: body.phone,
          ...(body.email ? { email: body.email } : {}),
          temporaryPassword: body.temporaryPassword,
          registrationNumber: body.bmdcNumber,
          isSpecialist: body.isSpecialist,
          ...(body.isSpecialist && body.specialistDegree ? { specialistDegree: body.specialistDegree } : {}),
          specialtyIds: [body.specialtyId],
          experienceYears: body.experienceYears,
          consultationFee: body.consultationFee,
          languages: body.languages,
        }),
  uploadPaper: async (v: Pick<DoctorVerification, 'id' | 'doctorId'>, kind: DocumentKind, file: File): Promise<void> => {
    if (USE_MOCK_API) await mock.uploadPaper(v.id, kind, file);
    else await uploadPaperToApi(v.doctorId, kind, file);
  },
  reviews: (): Promise<ModeratedReview[]> => (USE_MOCK_API ? mock.getReviews() : live.reviews()),
  moderateReview: (id: string, body: ModerateReview): Promise<ModeratedReview> =>
    USE_MOCK_API ? mock.moderateReview(id, body) : live.moderateReview(id, body),
  appointments: (): Promise<AdminAppointment[]> => (USE_MOCK_API ? mock.getAppointments() : live.appointments()),
  auditLogs: (): Promise<AuditLog[]> => (USE_MOCK_API ? mock.getAuditLogs() : live.auditLogs()),

  specialties: (): Promise<Specialty[]> => (USE_MOCK_API ? mm.getSpecialties() : live.specialties()),
  saveSpecialty: (id: string | null, body: SpecialtyInput): Promise<Specialty> =>
    USE_MOCK_API ? mm.saveSpecialty(id, body) : live.saveSpecialty(id, body),
  clinics: (): Promise<Clinic[]> => (USE_MOCK_API ? mm.getClinics() : live.clinics()),
  saveClinic: (id: string | null, body: ClinicInput): Promise<Clinic> =>
    USE_MOCK_API ? mm.saveClinic(id, body) : live.saveClinic(id, body),
  setClinicStatus: (id: string, status: Clinic['status'], reason: string): Promise<Clinic> =>
    USE_MOCK_API ? mm.setClinicStatus(id, status, reason) : live.setClinicStatus(id, status),

  tickets: (): Promise<SupportTicket[]> => (USE_MOCK_API ? mm.getTickets() : live.tickets()),
  updateTicket: (id: string, body: TicketUpdate): Promise<SupportTicket> =>
    USE_MOCK_API ? mm.updateTicket(id, body) : live.updateTicket(id, body),

  sources: (): Promise<AiSource[]> => (USE_MOCK_API ? mm.getSources() : live.sources()),
  addSource: (body: AiSourceInput): Promise<AiSource> => (USE_MOCK_API ? mm.addSource(body) : live.addSource(body)),
  reviewSource: (id: string, status: 'approved' | 'retired', reviewer: string, reason: string): Promise<AiSource> =>
    USE_MOCK_API ? mm.reviewSource(id, status, reviewer, reason) : live.reviewSource(id, status, reviewer, reason),
  incidents: (): Promise<AiIncident[]> => (USE_MOCK_API ? mm.getIncidents() : live.incidents()),
  updateIncident: (id: string, body: IncidentUpdate): Promise<AiIncident> =>
    USE_MOCK_API ? mm.updateIncident(id, body) : live.updateIncident(id, body),

  templates: (): Promise<NotificationTemplate[]> => (USE_MOCK_API ? mm.getTemplates() : live.templates()),
  saveTemplate: (id: string, body: TemplateInput): Promise<NotificationTemplate> =>
    USE_MOCK_API ? mm.saveTemplate(id, body) : live.saveTemplate(id, body),

  roles: (): Promise<AdminRole[]> => (USE_MOCK_API ? mm.getRoles() : live.roles()),
  setRolePermissions: (id: string, permissions: Permission[], reason: string): Promise<AdminRole> =>
    USE_MOCK_API ? mm.setRolePermissions(id, permissions, reason) : live.setRolePermissions(id, permissions, reason),

  flags: (): Promise<FeatureFlag[]> => (USE_MOCK_API ? mm.getFlags() : live.flags()),
  updateFlag: (key: string, body: FlagUpdate): Promise<FeatureFlag> =>
    USE_MOCK_API ? mm.updateFlag(key, body) : live.updateFlag(key, body),
  sms: (): Promise<SmsSettings> => (USE_MOCK_API ? mm.getSms() : live.smsSettings()),
  saveSms: (body: SmsSave): Promise<SmsSettings> => (USE_MOCK_API ? mm.saveSms(body) : live.saveSms(body)),
  testSms: (phone: string): Promise<SmsTestResult> => (USE_MOCK_API ? mm.testSms(phone) : live.testSms(phone)),
  settings: (): Promise<SystemSettings> => (USE_MOCK_API ? mm.getSettings() : live.settings()),
  saveSettings: (body: SystemSettings, reason: string): Promise<SystemSettings> =>
    USE_MOCK_API ? mm.saveSettings(body, reason) : live.saveSettings(body, reason),
};

/** API upload: ask for an upload slot, send the file to storage as a form, then confirm it */
async function uploadPaperToApi(doctorId: string, kind: DocumentKind, file: File): Promise<void> {
  const path = `/admin/doctors/${enc(doctorId)}/documents/${kind.replace(/_/g, '-')}`;
  const start = await request<{ upload: { url: string; fields: Record<string, string>; fileField: string } }>('post', path, {
    mimeType: file.type,
    sizeBytes: file.size,
  });
  const form = new FormData();
  for (const [k, v] of Object.entries(start.upload.fields)) form.append(k, v);
  form.append(start.upload.fileField, file);
  const res = await fetch(start.upload.url, { method: 'POST', body: form });
  if (!res.ok) throw new Error('The file could not be uploaded. Please try again.');
  await request('post', `${path}/complete`);
}

/** add a doctor met in person, then return their new application so its papers can be uploaded */
async function addDoctorToApi(body: object): Promise<DoctorVerification> {
  const r = await request<{ doctorId: string }>('post', '/admin/doctors', body);
  const v = (await live.verifications()).find((x) => x.doctorId === r.doctorId);
  if (!v) throw new Error('The doctor was added, but the application could not be loaded. Refresh the page.');
  return v;
}
