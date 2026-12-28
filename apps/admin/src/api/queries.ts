import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from './endpoints';
import type { ModerateReview, SetUserStatus, VerifyDecision } from './types';

export const keys = {
  overview: ['overview'] as const,
  users: ['users'] as const,
  verifications: ['verifications'] as const,
  reviews: ['reviews'] as const,
  appointments: ['appointments'] as const,
  audit: ['audit'] as const,
};

export const useOverview = () => useQuery({ queryKey: keys.overview, queryFn: api.overview });
export const useUsers = () => useQuery({ queryKey: keys.users, queryFn: api.users });
export const useVerifications = () => useQuery({ queryKey: keys.verifications, queryFn: api.verifications });
export const useReviews = () => useQuery({ queryKey: keys.reviews, queryFn: api.reviews });
export const useAppointments = () => useQuery({ queryKey: keys.appointments, queryFn: api.appointments });
export const useAuditLogs = () => useQuery({ queryKey: keys.audit, queryFn: api.auditLogs });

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

export function useModerateReview() {
  const after = useAfterAction(keys.reviews);
  return useMutation({ mutationFn: ({ id, ...body }: ModerateReview & { id: string }) => api.moderateReview(id, body), onSuccess: after });
}
