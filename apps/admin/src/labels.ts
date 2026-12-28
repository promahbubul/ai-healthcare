import type { AiFeature, Permission } from '@/api/types';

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
];
