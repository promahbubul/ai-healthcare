/**
 * Sign-in and the patient's own profile on the backend (`/auth`, `/patients/me`).
 * Used by the auth store when EXPO_PUBLIC_API_URL is set.
 */
import { apiRequest } from './client';

export type LoginResult =
  | { mfaRequired: true; mfaToken: string }
  | { mfaRequired?: undefined; accessToken: string; refreshToken: string; mustChangePassword: boolean; mustAcceptTerms: boolean };

export type TokenPair = { accessToken: string; refreshToken: string };

export type Me = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  roles: ('PATIENT' | 'DOCTOR' | 'ADMIN' | 'SUPPORT')[];
  mustChangePassword: boolean;
  mustAcceptTerms: boolean;
  termsVersion: string;
  patientProfile: { id: string; preferredLanguage: 'EN' | 'BN' } | null;
  doctorProfile: { id: string; verificationStatus: string } | null;
};

export type ServerPatient = {
  id: string;
  dateOfBirth: string | null; // ISO
  sex: string | null;
  bloodGroup: string | null;
  heightCm: number | null;
  preferredLanguage: 'EN' | 'BN';
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
  user: { fullName: string; email: string | null; phone: string | null };
  allergies: { id: string; allergen: string }[];
  conditions: { id: string; conditionName: string }[];
};

export type PatientPatch = Partial<{
  fullName: string;
  dateOfBirth: string | null; // YYYY-MM-DD
  sex: string | null;
  bloodGroup: string | null;
  heightCm: number | null;
  preferredLanguage: 'EN' | 'BN';
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
}>;

export const accountApi = {
  login: (identifier: string, password: string) => apiRequest<LoginResult>('POST', '/auth/login', { identifier, password }),
  register: (body: {
    fullName: string;
    phone: string;
    email?: string;
    password: string;
    role: 'PATIENT' | 'DOCTOR';
    acceptedTermsVersion: string;
    /** patients: saved on the new profile */
    dateOfBirth?: string; // YYYY-MM-DD
    sex?: string;
  }) => apiRequest<{ userId: string; verificationSentTo: string; identifier?: string; testCode?: string }>('POST', '/auth/register', body),
  verifyOtp: (identifier: string, code: string) => apiRequest<TokenPair>('POST', '/auth/verify-otp', { identifier, code }),
  resendOtp: (identifier: string) => apiRequest<void>('POST', '/auth/resend-otp', { identifier }),
  forgotPassword: (identifier: string) => apiRequest<void>('POST', '/auth/forgot-password', { identifier }),
  resetPassword: (identifier: string, code: string, newPassword: string) =>
    apiRequest<void>('POST', '/auth/reset-password', { identifier, code, newPassword }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<void>('POST', '/auth/change-password', { currentPassword, newPassword }),
  acceptTerms: (acceptedTermsVersion: string) => apiRequest<unknown>('POST', '/auth/accept-terms', { acceptedTermsVersion }),
  me: () => apiRequest<Me>('GET', '/auth/me'),
  logout: () => apiRequest<void>('POST', '/auth/logout'),

  patient: () => apiRequest<ServerPatient>('GET', '/patients/me'),
  updatePatient: (body: PatientPatch) => apiRequest<ServerPatient>('PATCH', '/patients/me', body),
  addAllergy: (allergen: string) => apiRequest<{ id: string }>('POST', '/patients/me/allergies', { allergen }),
  removeAllergy: (id: string) => apiRequest<void>('DELETE', `/patients/me/allergies/${encodeURIComponent(id)}`),
  addCondition: (conditionName: string) => apiRequest<{ id: string }>('POST', '/patients/me/conditions', { conditionName }),
  removeCondition: (id: string) => apiRequest<void>('DELETE', `/patients/me/conditions/${encodeURIComponent(id)}`),
};
