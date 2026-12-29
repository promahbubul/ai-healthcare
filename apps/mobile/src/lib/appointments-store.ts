import { useSyncExternalStore } from 'react';

import { doctors, patient, type Doctor } from '@/lib/mock-data';

/**
 * Demo booking "server" until the app talks to the appointments API.
 *
 * Patients book a **session**, not a time: a doctor's weekly hours, either at
 * the clinic or online, each taking at most `max` patients. The patient picks a
 * date and a session and gets the next serial; everyone waits from the start and
 * the doctor sees them in serial order. (API: GET /doctors/:id/availability →
 * days[].sessions, POST /appointments { sessionId, date }.)
 *
 * Times are stored as UTC ISO strings and always shown in Bangladesh time (readme §3.5: time-zone-safe).
 */
export const TIME_ZONE = 'Asia/Dhaka';
export const BOOKING_DAYS = 7;

export type ConsultationType = 'video' | 'in_person';
/** pending_payment: an online visit booked but not paid yet; it holds a place but has no serial until paid */
export type AppointmentStatus = 'pending_payment' | 'requested' | 'confirmed' | 'cancelled' | 'completed';

/**
 * Online visits are paid when booked, through SSLCommerz (API: the appointment's `payment`).
 * refund_pending → refunded after a paid booking is cancelled in time, the doctor cancels or does not see the patient.
 */
export type PaymentState = 'pending' | 'paid' | 'expired' | 'refund_pending' | 'refunded';

export type AppointmentPayment = {
  status: PaymentState;
  amount: number;
  /** pending: pay before this, or the booking is released */
  payBy?: string;
  paidAt?: string;
  /** e.g. "bKash", "Nagad", "Visa card" */
  method?: string;
  refundAmount?: number;
  refundedAt?: string;
};

/** minutes to pay for an online visit before the place is released (backend PAYMENT_TIMEOUT_MINUTES) */
export const PAYMENT_MINUTES = 15;

export type Appointment = {
  id: string;
  doctorId: string;
  /** the weekly session booked (doctorId:index); absent on old time bookings */
  sessionId?: string;
  /** when the session starts: everyone in it waits from then */
  startsAt: string;
  /** when the session ends */
  endsAt?: string;
  /** place in the session's queue, in booking order */
  serial?: number;
  type: ConsultationType;
  reason: string;
  patientName: string;
  fee: number;
  status: AppointmentStatus;
  createdAt: string;
  /** set when the patient cancels */
  cancelledAt?: string;
  cancelReason?: string;
  /** start before the latest reschedule */
  rescheduledFrom?: string;
  /** video visits: the Google account invited to the Meet (only this one can join) */
  videoEmail?: string;
  /** online visits: paid in the app when booked. Clinic visits are paid at the clinic and have none. */
  payment?: AppointmentPayment;
};

/** a doctor's weekly session (Bangladesh time); weekday 0 = Sunday … 6 = Saturday */
type WeeklySession = { weekdays: number[]; from: [number, number]; to: [number, number]; type: ConsultationType; max: number };

// Friday off for everyone. Each doctor sets clinic and online days, hours and how many patients each takes.
const scheduleByDoctor: Record<string, WeeklySession[]> = {
  d1: [
    { weekdays: [0, 1, 2, 3, 4, 6], from: [13, 0], to: [15, 0], type: 'video', max: 30 },
    { weekdays: [0, 2, 4, 6], from: [17, 0], to: [20, 0], type: 'in_person', max: 25 },
  ],
  d2: [
    { weekdays: [0, 1, 2, 3, 4], from: [9, 0], to: [12, 0], type: 'in_person', max: 25 },
    { weekdays: [6, 1, 3], from: [19, 0], to: [21, 0], type: 'video', max: 20 },
  ],
  d3: [
    { weekdays: [0, 1, 2, 3, 4, 6], from: [16, 0], to: [20, 0], type: 'in_person', max: 30 },
    { weekdays: [2, 4], from: [13, 0], to: [15, 0], type: 'video', max: 30 },
  ],
  d4: [{ weekdays: [6, 0, 1, 2, 3], from: [11, 0], to: [13, 0], type: 'in_person', max: 25 }],
  d5: [
    { weekdays: [6, 1, 3], from: [9, 0], to: [11, 0], type: 'in_person', max: 20 },
    { weekdays: [0, 1, 2, 3, 4, 6], from: [13, 0], to: [15, 0], type: 'video', max: 30 },
    { weekdays: [6, 1, 3], from: [16, 0], to: [18, 0], type: 'in_person', max: 20 },
  ],
};

/** the doctor sees about one patient every 15 minutes (the demo's "now seeing" moves at this pace) */
export const MINUTES_PER_SERIAL = 15;

const DHAKA_OFFSET_MIN = 6 * 60; // UTC+6, no DST

/** calendar day (YYYY-MM-DD) in Dhaka for a moment */
export function dhakaDay(date: Date) {
  return new Date(date.getTime() + DHAKA_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

/** next BOOKING_DAYS calendar days in Dhaka, starting today */
export function bookingDays(now = new Date()) {
  const start = new Date(`${dhakaDay(now)}T00:00:00Z`);
  return Array.from({ length: BOOKING_DAYS }, (_, i) =>
    new Date(start.getTime() + i * 86_400_000).toISOString().slice(0, 10),
  );
}

/** UTC ISO string for a wall-clock time on a Dhaka day (YYYY-MM-DD) */
export function dhakaTime(day: string, hour: number, minute: number) {
  const local = `${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`;
  return new Date(new Date(local).getTime() - DHAKA_OFFSET_MIN * 60_000).toISOString();
}

const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

// small stable hash so the same sessions look equally busy on every visit
function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export type Session = {
  /** the weekly session (book with it and the day) */
  id: string;
  doctorId: string;
  day: string;
  type: ConsultationType;
  startsAt: string;
  endsAt: string;
  /** most patients the doctor takes in it */
  max: number;
  /** serials already given */
  taken: number;
  left: number;
  /** the serial the next booking gets */
  nextSerial: number;
  /** null when it can be booked */
  closed: null | 'ended' | 'full';
  /** this patient already has a serial in it */
  mine: boolean;
};

let lastVideoEmail = 'rakib.ahmed@gmail.com';
let appointments: Appointment[] = [];

/** active bookings of this demo patient in one session on one day */
const ownIn = (sessionId: string, day: string, exceptId?: string) =>
  appointments.filter(
    (a) => a.sessionId === sessionId && a.status !== 'cancelled' && a.id !== exceptId && dhakaDay(new Date(a.startsAt)) === day,
  );

/** the doctor's sessions on a Dhaka day, earliest first */
export function sessionsFor(doctorId: string, day: string, now = new Date(), exceptId?: string): Session[] {
  const weekday = weekdayOf(day);
  return (scheduleByDoctor[doctorId] ?? [])
    .map((w, index) => ({ w, id: `${doctorId}:${index}` }))
    .filter(({ w }) => w.weekdays.includes(weekday))
    .map(({ w, id }) => {
      const startsAt = dhakaTime(day, ...w.from);
      const endsAt = dhakaTime(day, ...w.to);
      // other patients' serials: stable per session and day; now and then a session is full
      const h = hash(`${id}@${day}`);
      const others = h % 9 === 0 ? w.max : h % Math.min(w.max, 16);
      const mine = ownIn(id, day, exceptId);
      const taken = Math.min(w.max, Math.max(others, ...mine.map((a) => a.serial ?? 0)));
      // stop taking serials shortly before the session ends
      const ended = new Date(endsAt).getTime() - MINUTES_PER_SERIAL * 60_000 <= now.getTime();
      return {
        id,
        doctorId,
        day,
        type: w.type,
        startsAt,
        endsAt,
        max: w.max,
        taken,
        left: w.max - taken,
        nextSerial: taken + 1,
        closed: ended ? ('ended' as const) : taken >= w.max ? ('full' as const) : null,
        mine: mine.length > 0,
      };
    })
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function findSession(sessionId: string, day: string, exceptId?: string) {
  const doctorId = sessionId.split(':')[0];
  return sessionsFor(doctorId, day, new Date(), exceptId).find((s) => s.id === sessionId) ?? null;
}

/** the next sessions still taking bookings, soonest first */
export function nextOpenSessions(doctorId: string, count: number, now = new Date()) {
  return bookingDays(now)
    .flatMap((day) => sessionsFor(doctorId, day, now))
    .filter((s) => !s.closed)
    .slice(0, count);
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** the doctor's weekly sessions for display, e.g. { type: 'video', days: 'Sat, Sun, Mon', hours: '1:00 PM – 3:00 PM', max: 30 } */
export function weeklySessions(doctorId: string) {
  const anyDay = '2026-01-04';
  return (scheduleByDoctor[doctorId] ?? []).map((w) => ({
    type: w.type,
    // Saturday first, as the week runs in Bangladesh
    days: [6, 0, 1, 2, 3, 4, 5].filter((d) => w.weekdays.includes(d)).map((d) => WEEKDAY_SHORT[d]).join(', '),
    hours: `${formatTime(dhakaTime(anyDay, ...w.from))} – ${formatTime(dhakaTime(anyDay, ...w.to))}`,
    max: w.max,
  }));
}

/** which kinds of session the doctor holds: clinic, online or both */
export const sessionTypesOf = (doctorId: string) => [...new Set((scheduleByDoctor[doctorId] ?? []).map((w) => w.type))];

/** why this patient cannot take a serial in the session, or null */
function sessionDenial(s: Session | null): string | null {
  if (!s) return 'The doctor does not hold this session on that day. Please choose again.';
  if (s.closed === 'ended') return 'This session is over. Please choose another date.';
  if (s.closed === 'full') return `Bookings for ${relativeDay(s.startsAt).replace(/^(Today|Tomorrow)$/, (d) => d.toLowerCase())} are full (${s.max} patients). Please book another date.`;
  if (s.mine) return 'You already have a serial in this session.';
  return null;
}

/** demo: an online follow-up with Dr. Mahmud in the next 1–3 PM session, serial 4 */
function seedAppointment(): Appointment {
  const now = new Date();
  const doctor = doctors[0];
  const session = nextOpenSessions(doctor.id, 20, now).find((s) => s.type === 'video')!;
  return {
    id: 'apt_demo1',
    doctorId: doctor.id,
    sessionId: session.id,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    serial: 4,
    type: 'video',
    reason: 'Follow-up: blood pressure',
    patientName: patient.fullName,
    fee: feeFor(doctor, 'video'),
    status: 'confirmed',
    createdAt: now.toISOString(),
    videoEmail: 'rakib.ahmed@gmail.com',
    payment: { status: 'paid', amount: feeFor(doctor, 'video'), paidAt: now.toISOString(), method: 'bKash' },
  };
}

/** demo: a completed clinic visit 5 days ago, for the after-visit summary and review screens */
function seedPastAppointment(): Appointment {
  const doctor = doctors[2];
  const day = new Date(`${dhakaDay(new Date())}T00:00:00Z`).getTime() - 5 * 86_400_000;
  const startsAt = dhakaTime(new Date(day).toISOString().slice(0, 10), 19, 0);
  return {
    id: 'apt_demo_past',
    doctorId: doctor.id,
    startsAt,
    type: 'in_person',
    reason: 'Fever and sore throat',
    patientName: patient.fullName,
    fee: feeFor(doctor, 'in_person'),
    status: 'completed',
    createdAt: startsAt,
  };
}

appointments = [seedAppointment(), seedPastAppointment()];

const listeners = new Set<() => void>();
let snapshot: { appointments: Appointment[] } = { appointments };
const emit = () => {
  snapshot = { appointments };
  listeners.forEach((l) => l());
};

export function feeFor(doctor: Doctor, type: ConsultationType) {
  return type === 'video' ? (doctor.videoFee ?? doctor.fee) : doctor.fee;
}

/** free change of date or cancel until this many minutes before the session starts (backend PATIENT_CHANGE_CUTOFF_MINUTES) */
export const CHANGE_CUTOFF_MINUTES = 60;
/** the cutoff in words, for messages */
export const CHANGE_CUTOFF_LABEL = `${CHANGE_CUTOFF_MINUTES} minutes`;

/** can the patient still reschedule or cancel this appointment? */
export function canChange(a: Appointment, now = Date.now()) {
  return a.status === 'confirmed' && new Date(a.startsAt).getTime() - now > CHANGE_CUTOFF_MINUTES * 60_000;
}

/** an unpaid online booking the patient can still pay for */
export const awaitingPayment = (a: Appointment, now = Date.now()) =>
  a.status === 'pending_payment' && !!a.payment?.payBy && new Date(a.payment.payBy).getTime() > now;

/** an unpaid booking whose time to pay is over: released, nothing was charged */
function releaseExpired(now = Date.now()) {
  const expired = appointments.filter((a) => a.status === 'pending_payment' && !awaitingPayment(a, now));
  if (!expired.length) return;
  const at = new Date(now).toISOString();
  appointments = appointments.map((a) =>
    expired.includes(a)
      ? { ...a, status: 'cancelled', cancelledAt: at, cancelReason: 'Not paid in time', payment: a.payment && { ...a.payment, status: 'expired' } }
      : a,
  );
  emit();
}
// the server releases unpaid bookings on its own; the demo checks every 30 s
setInterval(() => releaseExpired(), 30_000);

/** demo: the gateway sends the refund back a few seconds after it is asked */
const DEMO_REFUND_MS = 5_000;
function refundLater(id: string) {
  setTimeout(() => {
    replace(id, (a) =>
      a.payment?.status === 'refund_pending' ? { ...a, payment: { ...a.payment, status: 'refunded', refundedAt: new Date().toISOString() } } : a,
    );
  }, DEMO_REFUND_MS);
}

/** when the visit is over for listing purposes: the end of its session, or 30 min after an old-style start */
export const visitEndsAt = (a: Appointment) => (a.endsAt ? new Date(a.endsAt).getTime() : new Date(a.startsAt).getTime() + 30 * 60_000);

let idCounter = 0;
/** unique even for two bookings in the same millisecond */
const newAppointmentId = () => `apt_${Date.now().toString(36)}${(idCounter++).toString(36)}`;

function replace(id: string, patch: (a: Appointment) => Appointment) {
  appointments = appointments.map((a) => (a.id === id ? patch(a) : a));
  emit();
}

export const appointmentsStore = {
  get: () => snapshot,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** take the next serial in a session. Returns the appointment, or an error message. */
  book: (input: {
    sessionId: string;
    day: string;
    reason: string;
    patientName: string;
    /** required for an online session */
    videoEmail?: string;
  }): Appointment | string => {
    const session = findSession(input.sessionId, input.day);
    const denial = sessionDenial(session);
    if (denial) return denial;
    const s = session!;
    if (s.type === 'video' && !input.videoEmail) return 'Add the Google account email for the video call.';
    const doctor = doctors.find((d) => d.id === s.doctorId)!;
    const fee = feeFor(doctor, s.type);
    // online visits are paid now: the place is held for PAYMENT_MINUTES and the serial comes with the payment
    const mustPay = s.type === 'video' && fee > 0;
    const appointment: Appointment = {
      id: newAppointmentId(),
      doctorId: doctor.id,
      sessionId: s.id,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      serial: mustPay ? undefined : s.nextSerial,
      type: s.type,
      reason: input.reason.trim(),
      patientName: input.patientName,
      fee,
      // clinic visits are taken at once until the session is full
      status: mustPay ? 'pending_payment' : 'confirmed',
      createdAt: new Date().toISOString(),
      ...(s.type === 'video' ? { videoEmail: input.videoEmail } : {}),
      ...(mustPay
        ? { payment: { status: 'pending' as const, amount: fee, payBy: new Date(Date.now() + PAYMENT_MINUTES * 60_000).toISOString() } }
        : {}),
    };
    if (input.videoEmail) lastVideoEmail = input.videoEmail;
    appointments = [appointment, ...appointments];
    emit();
    return appointment;
  },
  /** move to another session of the same doctor and type: a new serial at the end of it */
  reschedule: (id: string, to: { sessionId: string; day: string }): Appointment | string => {
    const current = appointments.find((a) => a.id === id);
    if (!current || !canChange(current)) return `Changes are only possible up to ${CHANGE_CUTOFF_LABEL} before the session starts.`;
    const session = findSession(to.sessionId, to.day, current.id);
    if (session && session.doctorId !== current.doctorId) return 'Choose a session of the same doctor.';
    if (session && session.type !== current.type) {
      return current.type === 'video' ? 'Choose another online session.' : 'Choose another clinic session.';
    }
    if (session && session.startsAt === current.startsAt) return 'This is already your session.';
    const denial = sessionDenial(session);
    if (denial) return denial;
    const s = session!;
    const updated: Appointment = {
      ...current,
      sessionId: s.id,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
      serial: s.nextSerial,
      rescheduledFrom: current.startsAt,
    };
    replace(id, () => updated);
    return updated;
  },
  /**
   * The payment went through (demo: the patient paid on the demo sheet; API: the app came back from SSLCommerz paid).
   * The serial is given now, in payment order. Returns the appointment, or an error message.
   */
  pay: (id: string, method: string): Appointment | string => {
    releaseExpired();
    const current = appointments.find((a) => a.id === id);
    if (!current) return 'Booking not found.';
    if (current.status !== 'pending_payment') {
      return current.status === 'cancelled' ? 'The time to pay is over and the place was released. Nothing was charged. Please book again.' : 'This booking is already paid.';
    }
    const session = current.sessionId ? findSession(current.sessionId, dhakaDay(new Date(current.startsAt)), current.id) : null;
    const paidAt = new Date().toISOString();
    if (!session || session.closed) {
      // paid, but the session filled up or ended meanwhile: refund in full
      replace(id, (a) => ({
        ...a,
        status: 'cancelled',
        cancelledAt: paidAt,
        cancelReason: 'The session filled up before the payment arrived',
        payment: { ...a.payment!, status: 'refund_pending', paidAt, method, refundAmount: a.payment!.amount },
      }));
      refundLater(id);
      return 'The session filled up before your payment arrived. The full amount is being refunded.';
    }
    const updated: Appointment = {
      ...current,
      status: 'confirmed',
      serial: session.nextSerial,
      payment: { ...current.payment!, status: 'paid', paidAt, method, payBy: undefined },
    };
    replace(id, () => updated);
    return updated;
  },
  /** cancel; the place in the session is free for others, and a paid online visit is refunded in full. Returns an error message, or null. */
  cancel: (id: string, reason: string): string | null => {
    const current = appointments.find((a) => a.id === id);
    // an unpaid booking can always be dropped: nothing was charged
    if (current?.status === 'pending_payment') {
      replace(id, (a) => ({
        ...a,
        status: 'cancelled',
        cancelledAt: new Date().toISOString(),
        cancelReason: reason,
        payment: a.payment && { ...a.payment, status: 'expired', payBy: undefined },
      }));
      return null;
    }
    if (!current || !canChange(current)) return `Cancelling is only possible up to ${CHANGE_CUTOFF_LABEL} before the session starts.`;
    const paid = current.payment?.status === 'paid';
    replace(id, (a) => ({
      ...a,
      status: 'cancelled',
      cancelledAt: new Date().toISOString(),
      cancelReason: reason,
      ...(paid ? { payment: { ...a.payment!, status: 'refund_pending' as const, refundAmount: a.payment!.amount } } : {}),
    }));
    if (paid) refundLater(id);
    return null;
  },
  /** the Google account for the video call; the old one loses access */
  setVideoEmail: (id: string, email: string) => {
    lastVideoEmail = email;
    replace(id, (a) => ({ ...a, videoEmail: email }));
  },
  /** prefill for the next video booking */
  lastVideoEmail: () => lastVideoEmail,
  /** pre-consultation note for the doctor */
  updateReason: (id: string, reason: string) => replace(id, (a) => ({ ...a, reason: reason.trim() })),
};

/** confirmed appointments that have not ended yet, and online bookings still waiting for payment; soonest first */
export function upcomingAppointments(list: Appointment[], now = Date.now()) {
  return list
    .filter((a) => (a.status === 'confirmed' || awaitingPayment(a, now)) && visitEndsAt(a) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function useAppointments() {
  return useSyncExternalStore(appointmentsStore.subscribe, appointmentsStore.get, appointmentsStore.get);
}

// ---- display helpers (always Dhaka time) ----

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, ...opts });
const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' });

export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
/** the time part of an appointment: "Serial 4 · from 1:00 PM" (old time bookings: "5:30 PM") */
export const whenLabel = (a: Appointment) =>
  a.serial
    ? `Serial ${a.serial} · from ${formatTime(a.startsAt)}`
    : a.status === 'pending_payment'
      ? `From ${formatTime(a.startsAt)} · serial after payment`
      : formatTime(a.startsAt);

/** "bKash", "Visa card" … with the amount: "৳800 paid by bKash" */
export function paymentLine(a: Appointment) {
  const p = a.payment;
  if (!p) return `৳${a.fee} · pay at the clinic`;
  switch (p.status) {
    case 'pending':
      return `৳${p.amount} · not paid yet`;
    case 'paid':
      return `৳${p.amount} paid${p.method ? ` by ${p.method}` : ''}`;
    case 'expired':
      return `৳${p.amount} · not paid, nothing was charged`;
    case 'refund_pending':
      return `৳${p.refundAmount ?? p.amount} refund on the way${p.method ? ` to your ${p.method}` : ''}`;
    case 'refunded':
      return `৳${p.refundAmount ?? p.amount} refunded${p.method ? ` to your ${p.method}` : ''}`;
  }
}
/** e.g. "Mon, 21 Dec 2026" */
export const formatDate = (iso: string) =>
  fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));

/** label parts for a day chip: { weekday: "Today" | "Mon", day: "21", month: "Dec" } */
export function dayLabel(day: string, index: number) {
  const date = new Date(`${day}T06:00:00Z`); // noon in Dhaka, safely inside the day
  return {
    weekday: index === 0 ? 'Today' : index === 1 ? 'Tmrw' : fmt({ weekday: 'short' }).format(date),
    day: fmt({ day: 'numeric' }).format(date),
    month: fmt({ month: 'short' }).format(date),
  };
}

/** morning / afternoon / evening bucket by Dhaka hour */
export function partOfDay(iso: string) {
  const hour = new Date(new Date(iso).getTime() + DHAKA_OFFSET_MIN * 60_000).getUTCHours();
  return hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
}

/** "Today", "Tomorrow" or e.g. "Wed, 23 Dec" */
export function relativeDay(iso: string, now = new Date()) {
  const day = dhakaDay(new Date(iso));
  const [today, tomorrow] = bookingDays(now);
  if (day === today) return 'Today';
  if (day === tomorrow) return 'Tomorrow';
  return fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(iso));
}
