import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

import type { IconName } from '@/components/icon';
import type { Tone } from '@/components/status-pill';
import { practiceApi } from '@/lib/api/practice';
import type { ApptStatus, DoctorAppointment, VerificationStatus } from '@/lib/api/practice-types';
import { dhakaDay, formatDate, formatTime } from '@/lib/appointments-store';
import { useRequest } from '@/lib/use-request';

export const APPT_STATUS: Record<ApptStatus, { label: string; tone: Tone; icon: IconName }> = {
  REQUESTED: { label: 'Needs confirming', tone: 'warning', icon: 'help-circle-outline' },
  CONFIRMED: { label: 'Confirmed', tone: 'neutral', icon: 'calendar-check' },
  CHECKED_IN: { label: 'Waiting', tone: 'warning', icon: 'account-clock' },
  IN_PROGRESS: { label: 'In consultation', tone: 'good', icon: 'stethoscope' },
  COMPLETED: { label: 'Completed', tone: 'good', icon: 'check-circle' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral', icon: 'close-circle-outline' },
  NO_SHOW: { label: 'No-show', tone: 'critical', icon: 'account-off-outline' },
};

export const VERIFICATION: Record<VerificationStatus, { label: string; tone: Tone; icon: IconName }> = {
  NOT_SUBMITTED: { label: 'Not submitted', tone: 'warning', icon: 'file-document-edit-outline' },
  PENDING: { label: 'Under review', tone: 'warning', icon: 'timer-sand' },
  APPROVED: { label: 'Verified', tone: 'good', icon: 'check-decagram' },
  REJECTED: { label: 'Needs changes', tone: 'critical', icon: 'alert-circle-outline' },
};

export const typeLabel = (t: DoctorAppointment['type']) => (t === 'ONLINE' ? 'Video' : 'In person');
export const typeIcon = (t: DoctorAppointment['type']): IconName => (t === 'ONLINE' ? 'video-outline' : 'hospital-building');

export const sexLabel = (s: string | null) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : null);
export const patientLine = (p: { age: number | null; sex: string | null }) =>
  [p.age !== null ? `${p.age} yrs` : null, sexLabel(p.sex)].filter(Boolean).join(' · ');

/** "Mon, 28 Dec · 4:30 PM" (Dhaka) */
export const whenLabel = (iso: string) => `${formatDate(iso).replace(/ \d{4}$/, '')} · ${formatTime(iso)}`;

export const todayInDhaka = () => dhakaDay(new Date());

/** Active = still to happen or happening now. */
export const isActiveStatus = (s: ApptStatus) => s === 'REQUESTED' || s === 'CONFIRMED' || s === 'CHECKED_IN' || s === 'IN_PROGRESS';

/** The doctor's own profile, reloaded whenever the screen comes into view. */
export function useMyPractice() {
  const req = useRequest(practiceApi.me);
  useOnFocus(req.run);
  return req;
}

/**
 * Run a request on every focus (lists that change on other screens), and once on mount.
 * The first screen shown right after login does not always get a focus event, which
 * left the doctor's Today screen empty until they switched tabs.
 */
export function useOnFocus(run: () => unknown) {
  const ran = useRef(false);
  useFocusEffect(
    useCallback(() => {
      ran.current = true;
      void run();
    }, [run]),
  );
  useEffect(() => {
    // the focus effect above runs first when it fires at all
    if (!ran.current) void run();
    // only on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "17:00" -> "5:00 PM" */
export function to12h(t: string) {
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** whether a booking belongs to the session that starts at `startsAt` (session bookings share its start) */
export const inSession = (a: { startsAt: string; type: string }, startsAt: string, type: string) =>
  a.type === type && Date.parse(a.startsAt) === Date.parse(startsAt);

/** the screen listing one session's patients by serial */
export const sessionHref = (startsAt: string, type: string) =>
  `/practice/session?startsAt=${encodeURIComponent(startsAt)}&type=${type}`;
