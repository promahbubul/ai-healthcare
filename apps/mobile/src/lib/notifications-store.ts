import type { Href } from 'expo-router';
import { useSyncExternalStore } from 'react';

import type { IconName } from '@/components/icon';
import { apiRequest, errorMessage, isNotFound, USE_MOCK_API } from '@/lib/api/client';
import { appointmentsStore, dhakaDay, formatTime, relativeDay } from '@/lib/appointments-store';
import { authStore } from '@/lib/auth-store';

/**
 * The in-app inbox. With the real API: GET /notifications (newest first),
 * POST /notifications/:id/read, POST /notifications/read-all, DELETE /notifications/:id.
 * The server's text is lock-screen safe (no names or medicines); `data` holds ids,
 * which pick the screen a tap opens. Without the API: demo notifications.
 */
export type NotificationType = 'appointment' | 'medication' | 'doctor' | 'report' | 'follow_up' | 'security';

export type AppNotification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  createdAt: string;
  readAt?: string;
  /** where tapping the notification goes */
  href?: Href;
};

export const typeMeta: Record<NotificationType, { label: string; icon: IconName }> = {
  appointment: { label: 'Appointment', icon: 'calendar-clock' },
  medication: { label: 'Medicine', icon: 'pill' },
  doctor: { label: 'Doctor update', icon: 'message-text-outline' },
  report: { label: 'Report', icon: 'file-document-outline' },
  follow_up: { label: 'Follow-up', icon: 'calendar-refresh' },
  security: { label: 'Account', icon: 'shield-lock-outline' },
};

const MIN = 60_000;
const HOUR = 60 * MIN;

function seed(): AppNotification[] {
  const now = Date.now();
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const apt = appointmentsStore.get().appointments.find((a) => a.id === 'apt_demo1');

  const list: AppNotification[] = [
    {
      id: 'n2',
      type: 'medication',
      title: 'Medicine reminder',
      body: 'Metformin 500 mg is due now. Mark it as taken on Home.',
      createdAt: ago(25 * MIN),
      href: '/',
    },
    {
      id: 'n3',
      type: 'report',
      title: 'AI explanation ready',
      body: 'Your Complete Blood Count (CBC) report has a plain-language explanation.',
      createdAt: ago(3 * HOUR),
      href: '/records',
    },
    {
      id: 'n4',
      type: 'doctor',
      title: 'Dr. Mahmud Hasan sent a note',
      body: 'Please bring your last 7 days of blood pressure readings to the follow-up.',
      createdAt: ago(20 * HOUR),
      readAt: ago(19 * HOUR),
      href: '/doctor/d1',
    },
    {
      id: 'n5',
      type: 'security',
      title: 'New sign-in to your account',
      body: 'Signed in on a new device. If this was not you, change your password now.',
      createdAt: ago(26 * HOUR),
      readAt: ago(25 * HOUR),
      href: '/account/privacy',
    },
    {
      id: 'n6',
      type: 'follow_up',
      title: 'Follow-up due with Dr. Kamrul Islam',
      body: 'It has been 3 months since your last visit. Book a check-up when you are ready.',
      createdAt: ago(3 * 24 * HOUR),
      readAt: ago(3 * 24 * HOUR - HOUR),
      href: '/doctor/d3',
    },
    {
      id: 'n7',
      type: 'report',
      title: 'Lipid profile uploaded',
      body: 'Your report from Ibn Sina Diagnostic was added to your records.',
      createdAt: ago(22 * 24 * HOUR),
      readAt: ago(22 * 24 * HOUR - HOUR),
      href: '/records',
    },
  ];

  if (apt) {
    const day = relativeDay(apt.startsAt);
    const when = day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : `on ${day}`;
    list.unshift({
      id: 'n1',
      type: 'appointment',
      title: `Video consultation ${when} at ${formatTime(apt.startsAt)}`,
      body: 'With Dr. Mahmud Hasan. You can join the call from 10 minutes before.',
      createdAt: ago(10 * MIN),
      href: `/appointment/${apt.id}`,
    });
  }
  return list;
}

/* ---- real API ---- */

type ApiNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
};

function typeOf(t: string): NotificationType {
  if (t.startsWith('SECURITY_') || t === 'ACCOUNT_DELETION_REJECTED') return 'security';
  if (t === 'MEDICATION_REMINDER') return 'medication';
  if (t.startsWith('PRESCRIPTION_') || t === 'RECORD_SHARED') return 'report';
  if (t === 'VISIT_SUMMARY_READY' || t === 'CONSULTATION_COMPLETED') return 'follow_up';
  if (t.startsWith('SUPPORT_')) return 'doctor';
  return 'appointment';
}

/** where a tap goes; the doctor app has its own appointment screens */
export function hrefFor(type: string, data: Record<string, unknown> | null | undefined): Href | undefined {
  const str = (k: string) => (typeof data?.[k] === 'string' ? (data[k] as string) : undefined);
  const doctor = authStore.get().role === 'doctor';
  const appointmentId = str('appointmentId');
  const prescriptionId = str('prescriptionId');
  const ticketId = str('ticketId');
  if (type === 'MEDICATION_REMINDER') return doctor ? undefined : '/';
  if (prescriptionId && !doctor) return { pathname: '/records/prescription/[id]', params: { id: prescriptionId } };
  if (ticketId) return { pathname: '/account/support/[id]', params: { id: ticketId } };
  if (appointmentId) {
    if (doctor) return { pathname: '/practice/appointment/[id]', params: { id: appointmentId } };
    if (type === 'VISIT_SUMMARY_READY') return { pathname: '/appointment/summary', params: { id: appointmentId } };
    return { pathname: '/appointment/[id]', params: { id: appointmentId } };
  }
  if (type.startsWith('SECURITY_') || type === 'ACCOUNT_DELETION_REJECTED') return doctor ? undefined : '/account/privacy';
  return undefined;
}

const fromApi = (n: ApiNotification): AppNotification => ({
  id: n.id,
  type: typeOf(n.type),
  title: n.title,
  body: n.body,
  createdAt: n.createdAt,
  ...(n.readAt ? { readAt: n.readAt } : {}),
  href: hrefFor(n.type, n.data),
});

let notifications: AppNotification[] = USE_MOCK_API ? seed() : [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

async function load() {
  const page = await apiRequest<{ items: ApiNotification[] }>('GET', '/notifications?pageSize=100');
  notifications = page.items.map(fromApi);
  emit();
}

if (!USE_MOCK_API) {
  let signedInAs: string | null = null;
  const check = () => {
    const { server, mustChangePassword, mustAcceptTerms } = authStore.get();
    const who = server && !mustChangePassword && !mustAcceptTerms ? server.me.id : null;
    if (who === signedInAs) return;
    signedInAs = who;
    notifications = [];
    emit();
    if (who) void load().catch(() => undefined);
  };
  authStore.subscribe(check);
  check();
}

const markLocal = (match: (n: AppNotification) => boolean) => {
  const at = new Date().toISOString();
  notifications = notifications.map((n) => (!n.readAt && match(n) ? { ...n, readAt: at } : n));
  emit();
};

export const notificationsStore = {
  get: () => notifications,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** fetch again (pull to refresh, a push arrived). Resolves to an error message, or null. */
  reload: async (): Promise<string | null> => {
    if (USE_MOCK_API) return null;
    try {
      await load();
      return null;
    } catch (err) {
      return errorMessage(err);
    }
  },
  markRead: (id: string) => {
    if (!notifications.some((n) => n.id === id && !n.readAt)) return;
    markLocal((n) => n.id === id);
    if (!USE_MOCK_API) void apiRequest('POST', `/notifications/${encodeURIComponent(id)}/read`).catch(() => undefined);
  },
  markAllRead: async (): Promise<string | null> => {
    if (!notifications.some((n) => !n.readAt)) return null;
    if (!USE_MOCK_API) {
      try {
        await apiRequest('POST', '/notifications/read-all');
      } catch (err) {
        return errorMessage(err);
      }
    }
    markLocal(() => true);
    return null;
  },
  remove: async (id: string): Promise<string | null> => {
    if (!USE_MOCK_API) {
      try {
        await apiRequest<void>('DELETE', `/notifications/${encodeURIComponent(id)}`);
      } catch (err) {
        if (!isNotFound(err)) return errorMessage(err);
      }
    }
    notifications = notifications.filter((n) => n.id !== id);
    emit();
    return null;
  },
};

/* ---- what to be notified about (GET/PUT /notifications/preferences) ---- */

export type NotificationPrefs = { appointmentReminders: boolean; medicationReminders: boolean; careUpdates: boolean };

export const notificationPrefs = {
  get: () => apiRequest<NotificationPrefs & { securityAlerts: boolean }>('GET', '/notifications/preferences'),
  set: (patch: Partial<NotificationPrefs>) =>
    apiRequest<NotificationPrefs & { securityAlerts: boolean }>('PUT', '/notifications/preferences', patch),
};

export function useNotifications() {
  return useSyncExternalStore(notificationsStore.subscribe, notificationsStore.get, notificationsStore.get);
}

export function useUnreadCount() {
  return useNotifications().filter((n) => !n.readAt).length;
}

/** "Today" / "Yesterday" / "Earlier" by Dhaka calendar day */
export function dayGroup(iso: string, now = new Date()) {
  const day = dhakaDay(new Date(iso));
  if (day === dhakaDay(now)) return 'Today';
  if (day === dhakaDay(new Date(now.getTime() - 24 * HOUR))) return 'Yesterday';
  return 'Earlier';
}

/** "Just now", "25 min ago", "3 h ago", else the Dhaka date */
export function timeAgo(iso: string, now = Date.now()) {
  const diff = now - new Date(iso).getTime();
  if (diff < MIN) return 'Just now';
  if (diff < HOUR) return `${Math.floor(diff / MIN)} min ago`;
  if (diff < 24 * HOUR) return `${Math.floor(diff / HOUR)} h ago`;
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short' }).format(new Date(iso));
}
