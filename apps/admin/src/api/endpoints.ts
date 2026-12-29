import { request, USE_MOCK_API } from './client';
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
  SystemSettings,
  TemplateInput,
  TicketUpdate,
  AdminAppointment,
  AdminSession,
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
  login: (email: string, password: string): Promise<AdminSession> =>
    USE_MOCK_API ? mock.login(email, password) : request('post', '/auth/admin/login', { email, password }),
  overview: (): Promise<Overview> => (USE_MOCK_API ? mock.getOverview() : request('get', '/admin/overview')),
  users: (): Promise<AdminUser[]> => (USE_MOCK_API ? mock.getUsers() : request('get', '/admin/users')),
  setUserStatus: (id: string, body: SetUserStatus): Promise<AdminUser> =>
    USE_MOCK_API ? mock.setUserStatus(id, body) : request('patch', `/admin/users/${enc(id)}/status`, body),
  verifications: (): Promise<DoctorVerification[]> =>
    USE_MOCK_API ? mock.getVerifications() : request('get', '/admin/doctors/verifications'),
  verifyDoctor: (id: string, body: VerifyDecision): Promise<DoctorVerification> =>
    USE_MOCK_API ? mock.verifyDoctor(id, body) : request('post', `/admin/doctors/verifications/${enc(id)}/decision`, body),
  addDoctor: (body: AddDoctorInput): Promise<DoctorVerification> =>
    USE_MOCK_API
      ? mock.addDoctor(body)
      : request('post', '/admin/doctors', {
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
  reviews: (): Promise<ModeratedReview[]> => (USE_MOCK_API ? mock.getReviews() : request('get', '/admin/reviews')),
  moderateReview: (id: string, body: ModerateReview): Promise<ModeratedReview> =>
    USE_MOCK_API ? mock.moderateReview(id, body) : request('patch', `/admin/reviews/${enc(id)}`, body),
  appointments: (): Promise<AdminAppointment[]> => (USE_MOCK_API ? mock.getAppointments() : request('get', '/admin/appointments')),
  auditLogs: (): Promise<AuditLog[]> => (USE_MOCK_API ? mock.getAuditLogs() : request('get', '/admin/audit-logs')),

  specialties: (): Promise<Specialty[]> => (USE_MOCK_API ? mm.getSpecialties() : request('get', '/admin/specialties')),
  saveSpecialty: (id: string | null, body: SpecialtyInput): Promise<Specialty> =>
    USE_MOCK_API ? mm.saveSpecialty(id, body) : id ? request('patch', `/admin/specialties/${enc(id)}`, body) : request('post', '/admin/specialties', body),
  clinics: (): Promise<Clinic[]> => (USE_MOCK_API ? mm.getClinics() : request('get', '/admin/clinics')),
  saveClinic: (id: string | null, body: ClinicInput): Promise<Clinic> =>
    USE_MOCK_API ? mm.saveClinic(id, body) : id ? request('patch', `/admin/clinics/${enc(id)}`, body) : request('post', '/admin/clinics', body),
  setClinicStatus: (id: string, status: Clinic['status'], reason: string): Promise<Clinic> =>
    USE_MOCK_API ? mm.setClinicStatus(id, status, reason) : request('patch', `/admin/clinics/${enc(id)}/status`, { status, reason }),

  tickets: (): Promise<SupportTicket[]> => (USE_MOCK_API ? mm.getTickets() : request('get', '/admin/support/tickets')),
  updateTicket: (id: string, body: TicketUpdate): Promise<SupportTicket> =>
    USE_MOCK_API ? mm.updateTicket(id, body) : request('patch', `/admin/support/tickets/${enc(id)}`, body),

  sources: (): Promise<AiSource[]> => (USE_MOCK_API ? mm.getSources() : request('get', '/admin/ai/sources')),
  addSource: (body: AiSourceInput): Promise<AiSource> => (USE_MOCK_API ? mm.addSource(body) : request('post', '/admin/ai/sources', body)),
  reviewSource: (id: string, status: 'approved' | 'retired', reviewer: string, reason: string): Promise<AiSource> =>
    USE_MOCK_API ? mm.reviewSource(id, status, reviewer, reason) : request('post', `/admin/ai/sources/${enc(id)}/review`, { status, reviewer, reason }),
  incidents: (): Promise<AiIncident[]> => (USE_MOCK_API ? mm.getIncidents() : request('get', '/admin/ai/incidents')),
  updateIncident: (id: string, body: IncidentUpdate): Promise<AiIncident> =>
    USE_MOCK_API ? mm.updateIncident(id, body) : request('patch', `/admin/ai/incidents/${enc(id)}`, body),

  templates: (): Promise<NotificationTemplate[]> => (USE_MOCK_API ? mm.getTemplates() : request('get', '/admin/notification-templates')),
  saveTemplate: (id: string, body: TemplateInput): Promise<NotificationTemplate> =>
    USE_MOCK_API ? mm.saveTemplate(id, body) : request('patch', `/admin/notification-templates/${enc(id)}`, body),

  roles: (): Promise<AdminRole[]> => (USE_MOCK_API ? mm.getRoles() : request('get', '/admin/roles')),
  setRolePermissions: (id: string, permissions: Permission[], reason: string): Promise<AdminRole> =>
    USE_MOCK_API ? mm.setRolePermissions(id, permissions, reason) : request('patch', `/admin/roles/${enc(id)}`, { permissions, reason }),

  flags: (): Promise<FeatureFlag[]> => (USE_MOCK_API ? mm.getFlags() : request('get', '/admin/feature-flags')),
  updateFlag: (key: string, body: FlagUpdate): Promise<FeatureFlag> =>
    USE_MOCK_API ? mm.updateFlag(key, body) : request('patch', `/admin/feature-flags/${enc(key)}`, body),
  settings: (): Promise<SystemSettings> => (USE_MOCK_API ? mm.getSettings() : request('get', '/admin/settings')),
  saveSettings: (body: SystemSettings, reason: string): Promise<SystemSettings> =>
    USE_MOCK_API ? mm.saveSettings(body, reason) : request('patch', '/admin/settings', { ...body, reason }),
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
