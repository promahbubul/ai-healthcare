import type { AiFeature, DocumentKind, DoctorVerification, Permission } from '@/api/types';

export const FEATURE_LABEL: Record<AiFeature, string> = {
  assistant: 'Health assistant',
  triage: 'Symptom triage',
  drug_check: 'Drug check',
  medicine_guide: 'Medicine guide',
  report_explain: 'Report explainer',
  visit_summary: 'Visit summary',
};

/** order and wording shown on the Roles page; `sensitive` ones get a warning marker */
export const PERMISSIONS: { key: Permission; label: string; description: string; sensitive?: boolean }[] = [
  { key: 'users.view', label: 'View users', description: 'See names, phone numbers and account status.' },
  { key: 'users.suspend', label: 'Suspend users', description: 'Block or restore sign-in for patients and doctors.', sensitive: true },
  { key: 'doctors.verify', label: 'Verify doctors', description: 'Approve or reject doctor applications.', sensitive: true },
  { key: 'reviews.moderate', label: 'Moderate reviews', description: 'Publish or hide flagged reviews.' },
  { key: 'appointments.view', label: 'View appointments', description: 'Monitor bookings (no clinical content).' },
  { key: 'support.handle', label: 'Handle support', description: 'Reply to and resolve support tickets.' },
  { key: 'clinics.manage', label: 'Manage clinics', description: 'Add and edit clinics and specialties.' },
  { key: 'ai.sources.manage', label: 'Manage AI sources', description: 'Approve or retire AI knowledge sources.', sensitive: true },
  { key: 'ai.incidents.manage', label: 'Manage AI incidents', description: 'Investigate and resolve AI safety incidents.' },
  { key: 'notifications.manage', label: 'Edit notifications', description: 'Change push, SMS and email text.' },
  { key: 'roles.manage', label: 'Manage roles', description: 'Change what each admin role can do.', sensitive: true },
  { key: 'settings.manage', label: 'Change settings', description: 'Feature flags and system settings.', sensitive: true },
  { key: 'audit.view', label: 'View audit log', description: 'See every admin action.' },
  { key: 'payments.manage', label: 'Manage payments', description: 'See payments, set the commission and retry refunds.', sensitive: true },
  { key: 'privacy.manage', label: 'Handle data requests', description: 'Review account deletion requests.', sensitive: true },
];


export const DOC_LABEL: Record<DocumentKind, string> = {
  bmdc_certificate: 'BMDC registration certificate',
  nid_front: 'National ID (front)',
  nid_back: 'National ID (back)',
  specialist_degree: 'Specialist degree certificate',
  photo: 'Photo',
};

/** papers an application must carry before it can be approved */
export const requiredPapers = (v: Pick<DoctorVerification, 'isSpecialist'>): DocumentKind[] => [
  'bmdc_certificate',
  'nid_front',
  'nid_back',
  ...(v.isSpecialist ? (['specialist_degree'] as const) : []),
];

/** required papers not uploaded yet */
export const missingPapers = (v: Pick<DoctorVerification, 'isSpecialist' | 'documents'>): DocumentKind[] =>
  requiredPapers(v).filter((k) => !v.documents.some((d) => d.kind === k));
