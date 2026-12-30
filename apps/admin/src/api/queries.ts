import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from './endpoints';
import type {
  AddDoctorInput,
  AiSourceInput,
  DocumentKind,
  DoctorVerification,
  Clinic,
  ClinicInput,
  FlagUpdate,
  IncidentUpdate,
  ModerateReview,
  Permission,
  SetUserStatus,
  SmsSave,
  SpecialtyInput,
  SystemSettings,
  TemplateInput,
  TicketUpdate,
  VerifyDecision,
} from './types';

export const keys = {
  overview: ['overview'] as const,
  users: ['users'] as const,
  verifications: ['verifications'] as const,
  reviews: ['reviews'] as const,
  appointments: ['appointments'] as const,
  audit: ['audit'] as const,
  specialties: ['specialties'] as const,
  clinics: ['clinics'] as const,
  tickets: ['tickets'] as const,
  sources: ['sources'] as const,
  incidents: ['incidents'] as const,
  templates: ['templates'] as const,
  roles: ['roles'] as const,
  flags: ['flags'] as const,
  settings: ['settings'] as const,
  sms: ['sms'] as const,
  commission: ['commission'] as const,
  payments: ['payments'] as const,
  paymentSummary: ['paymentSummary'] as const,
};

export const useOverview = (enabled = true) => useQuery({ queryKey: keys.overview, queryFn: api.overview, enabled });
export const useUsers = () => useQuery({ queryKey: keys.users, queryFn: api.users });
export const useVerifications = () => useQuery({ queryKey: keys.verifications, queryFn: api.verifications });
export const useReviews = () => useQuery({ queryKey: keys.reviews, queryFn: api.reviews });
export const useAppointments = () => useQuery({ queryKey: keys.appointments, queryFn: api.appointments });
export const useAuditLogs = () => useQuery({ queryKey: keys.audit, queryFn: api.auditLogs });
export const useSpecialties = () => useQuery({ queryKey: keys.specialties, queryFn: api.specialties });
export const useClinics = () => useQuery({ queryKey: keys.clinics, queryFn: api.clinics });
export const useTickets = () => useQuery({ queryKey: keys.tickets, queryFn: api.tickets });
export const useSources = () => useQuery({ queryKey: keys.sources, queryFn: api.sources });
export const useIncidents = () => useQuery({ queryKey: keys.incidents, queryFn: api.incidents });
export const useTemplates = () => useQuery({ queryKey: keys.templates, queryFn: api.templates });
export const useRoles = () => useQuery({ queryKey: keys.roles, queryFn: api.roles });
export const useFlags = () => useQuery({ queryKey: keys.flags, queryFn: api.flags });
export const useSms = () => useQuery({ queryKey: keys.sms, queryFn: api.sms });
export const useSettings = () => useQuery({ queryKey: keys.settings, queryFn: api.settings });
export const useCommission = () => useQuery({ queryKey: keys.commission, queryFn: api.commission });
export const usePayments = () => useQuery({ queryKey: keys.payments, queryFn: api.payments });
export const usePaymentSummary = (from: string, to: string) =>
  useQuery({ queryKey: [...keys.paymentSummary, from, to], queryFn: () => api.paymentSummary(from, to) });

/** every admin action changes the audit log and the overview counts too */
function useAfterAction(...extra: (readonly string[])[]) {
  const qc = useQueryClient();
  return () => Promise.all([...extra, keys.audit, keys.overview].map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export function useSetUserStatus() {
  const after = useAfterAction(keys.users);
  return useMutation({ mutationFn: ({ id, ...body }: SetUserStatus & { id: string }) => api.setUserStatus(id, body), onSuccess: after });
}

export function useVerifyDoctor() {
  const after = useAfterAction(keys.verifications, keys.users);
  return useMutation({ mutationFn: ({ id, ...body }: VerifyDecision & { id: string }) => api.verifyDoctor(id, body), onSuccess: after });
}

export function useAddDoctor() {
  const after = useAfterAction(keys.verifications, keys.users);
  return useMutation({ mutationFn: (body: AddDoctorInput) => api.addDoctor(body), onSuccess: after });
}

export function useUploadPaper() {
  const after = useAfterAction(keys.verifications);
  return useMutation({
    mutationFn: ({ v, kind, file }: { v: Pick<DoctorVerification, 'id' | 'doctorId'>; kind: DocumentKind; file: File }) => api.uploadPaper(v, kind, file),
    onSuccess: after,
  });
}

export function useCheckCredential() {
  const after = useAfterAction(keys.verifications);
  return useMutation({ mutationFn: (doctorId: string) => api.checkCredential(doctorId), onSuccess: after });
}

export function useModerateReview() {
  const after = useAfterAction(keys.reviews);
  return useMutation({ mutationFn: ({ id, ...body }: ModerateReview & { id: string }) => api.moderateReview(id, body), onSuccess: after });
}

export function useSaveSpecialty() {
  const after = useAfterAction(keys.specialties);
  return useMutation({ mutationFn: ({ id, ...body }: SpecialtyInput & { id: string | null }) => api.saveSpecialty(id, body), onSuccess: after });
}

export function useSaveClinic() {
  const after = useAfterAction(keys.clinics);
  return useMutation({ mutationFn: ({ id, ...body }: ClinicInput & { id: string | null }) => api.saveClinic(id, body), onSuccess: after });
}

export function useSetClinicStatus() {
  const after = useAfterAction(keys.clinics);
  return useMutation({ mutationFn: (v: { id: string; status: Clinic['status']; reason: string }) => api.setClinicStatus(v.id, v.status, v.reason), onSuccess: after });
}

export function useUpdateTicket() {
  const after = useAfterAction(keys.tickets);
  return useMutation({ mutationFn: ({ id, ...body }: TicketUpdate & { id: string }) => api.updateTicket(id, body), onSuccess: after });
}

export function useAddSource() {
  const after = useAfterAction(keys.sources);
  return useMutation({ mutationFn: (body: AiSourceInput) => api.addSource(body), onSuccess: after });
}

export function useReviewSource() {
  const after = useAfterAction(keys.sources);
  return useMutation({
    mutationFn: (v: { id: string; status: 'approved' | 'retired'; reviewer: string; reason: string }) => api.reviewSource(v.id, v.status, v.reviewer, v.reason),
    onSuccess: after,
  });
}

export function useUpdateIncident() {
  const after = useAfterAction(keys.incidents);
  return useMutation({ mutationFn: ({ id, body }: { id: string; body: IncidentUpdate }) => api.updateIncident(id, body), onSuccess: after });
}

export function useSaveTemplate() {
  const after = useAfterAction(keys.templates);
  return useMutation({ mutationFn: ({ id, ...body }: TemplateInput & { id: string }) => api.saveTemplate(id, body), onSuccess: after });
}

export function useSetRolePermissions() {
  const after = useAfterAction(keys.roles);
  return useMutation({ mutationFn: (v: { id: string; permissions: Permission[]; reason: string }) => api.setRolePermissions(v.id, v.permissions, v.reason), onSuccess: after });
}

export function useUpdateFlag() {
  const after = useAfterAction(keys.flags);
  return useMutation({ mutationFn: ({ key, ...body }: FlagUpdate & { key: string }) => api.updateFlag(key, body), onSuccess: after });
}

export function useSaveSettings() {
  const after = useAfterAction(keys.settings);
  return useMutation({ mutationFn: (v: { settings: SystemSettings; reason: string }) => api.saveSettings(v.settings, v.reason), onSuccess: after });
}

export function useSaveSms() {
  const after = useAfterAction(keys.sms);
  return useMutation({ mutationFn: (body: SmsSave) => api.saveSms(body), onSuccess: after });
}

export function useTestSms() {
  return useMutation({ mutationFn: (phone: string) => api.testSms(phone) });
}

export function useSetCommission() {
  const after = useAfterAction(keys.commission);
  return useMutation({ mutationFn: (v: { percent: number; note?: string }) => api.setCommission(v.percent, v.note), onSuccess: after });
}

export function useRetryRefund() {
  const after = useAfterAction(keys.payments, keys.paymentSummary);
  return useMutation({ mutationFn: (id: string) => api.retryRefund(id), onSuccess: after });
}
