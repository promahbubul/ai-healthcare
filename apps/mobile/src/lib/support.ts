import type { Tone } from '@/components/status-pill';
import type { IconName } from '@/components/icon';
import type { TicketCategory, TicketStatus } from '@/lib/api/types';
import { formatDate, formatTime } from '@/lib/appointments-store';

/** Patient-facing names for the backend's ticket categories, in the order shown on the form. */
export const TICKET_CATEGORIES: { value: TicketCategory; label: string; icon: IconName }[] = [
  { value: 'APPOINTMENT', label: 'Appointment', icon: 'calendar-alert' },
  { value: 'PAYMENT', label: 'Payment / refund', icon: 'cash-refund' },
  { value: 'ACCOUNT', label: 'Account & login', icon: 'account-key-outline' },
  { value: 'TECHNICAL', label: 'App problem', icon: 'bug-outline' },
  { value: 'MEDICAL_RECORD', label: 'Medical records', icon: 'file-document-outline' },
  { value: 'PRIVACY', label: 'Privacy', icon: 'lock-outline' },
  { value: 'OTHER', label: 'Other', icon: 'help-circle-outline' },
];

export const categoryLabel = (c: TicketCategory) => TICKET_CATEGORIES.find((x) => x.value === c)?.label ?? 'Other';
export const categoryIcon = (c: TicketCategory): IconName =>
  TICKET_CATEGORIES.find((x) => x.value === c)?.icon ?? 'help-circle-outline';

/** Categories where linking an appointment helps support find the booking. */
export const needsAppointment = (c: TicketCategory | undefined) => c === 'APPOINTMENT' || c === 'PAYMENT';

export const STATUS_VIEW: Record<TicketStatus, { label: string; tone: Tone; icon: IconName }> = {
  OPEN: { label: 'Open', tone: 'neutral', icon: 'email-outline' },
  IN_PROGRESS: { label: 'In progress', tone: 'warning', icon: 'progress-clock' },
  RESOLVED: { label: 'Resolved', tone: 'good', icon: 'check-circle' },
  CLOSED: { label: 'Closed', tone: 'neutral', icon: 'lock-outline' },
};

export const isActive = (s: TicketStatus) => s === 'OPEN' || s === 'IN_PROGRESS';

/** Short reference the user can quote on the phone, e.g. "#4F2A91". */
export const ticketRef = (id: string) => `#${id.replace(/[^a-z0-9]/gi, '').slice(-6).toUpperCase()}`;

/** "21 Dec 2026, 4:05 PM" in Dhaka time */
export const formatWhenFull = (iso: string) => `${formatDate(iso).replace(/^\w+, /, '')}, ${formatTime(iso)}`;

export const SUBJECT_MIN = 3;
export const SUBJECT_MAX = 200;
export const BODY_MIN = 10;
export const BODY_MAX = 5000;
