import { request, USE_MOCK_API } from './client';
import * as mock from './mock';
import type {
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
  reviews: (): Promise<ModeratedReview[]> => (USE_MOCK_API ? mock.getReviews() : request('get', '/admin/reviews')),
  moderateReview: (id: string, body: ModerateReview): Promise<ModeratedReview> =>
    USE_MOCK_API ? mock.moderateReview(id, body) : request('patch', `/admin/reviews/${enc(id)}`, body),
  appointments: (): Promise<AdminAppointment[]> => (USE_MOCK_API ? mock.getAppointments() : request('get', '/admin/appointments')),
  auditLogs: (): Promise<AuditLog[]> => (USE_MOCK_API ? mock.getAuditLogs() : request('get', '/admin/audit-logs')),
};
