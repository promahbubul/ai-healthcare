import { useSyncExternalStore } from 'react';

import { doctors, patient, type Doctor } from '@/lib/mock-data';

/**
 * Demo booking "server" until the Express appointments API is ready.
 * TODO: GET /doctors/:id/slots, POST /appointments (the API owns slot locking and double-booking checks).
 *
 * Times are stored as UTC ISO strings and always shown in Bangladesh time (readme §3.5: time-zone-safe).
 */
export const TIME_ZONE = 'Asia/Dhaka';
/** how long a chosen slot is held for the patient before it is released (readme §3.5: slot locking + expiry) */
export const HOLD_MINUTES = 5;
export const BOOKING_DAYS = 7;

export type ConsultationType = 'video' | 'in_person';
export type AppointmentStatus = 'requested' | 'confirmed' | 'cancelled' | 'completed';

export type Slot = { id: string; doctorId: string; startsAt: string; available: boolean };

export type Appointment = {
  id: string;
  doctorId: string;
  slotId: string;
  startsAt: string;
  type: ConsultationType;
  reason: string;
  patientName: string;
  fee: number;
  status: AppointmentStatus;
  createdAt: string;
  /** set when the patient cancels */
  cancelledAt?: string;
  cancelReason?: string;
  /** start time before the latest reschedule */
  rescheduledFrom?: string;
  /** video visits: the Google account invited to the Meet (only this one can join) */
  videoEmail?: string;
  /**
   * video visits are booked by day, not time: startsAt is when the doctor's online
   * session begins (everyone waits from then), endsAt when it ends, serial the
   * patient's place in that day's queue.
   */
  serial?: number;
  endsAt?: string;
};

export type Hold = { slotId: string; expiresAt: number };

// clinic hours in Dhaka time; each doctor works a different pattern
const hoursByDoctor: Record<string, number[]> = {
  d1: [10, 11, 17, 18, 19],
  d2: [9, 10, 11, 15, 16],
  d3: [16, 17, 18, 19, 20],
  d4: [11, 12, 15, 16],
  d5: [9, 10, 16, 17, 18],
};

/** online hours in Dhaka time [start, end); kept apart from clinic hours so the two never clash */
const videoHoursByDoctor: Record<string, [number, number]> = {
  d1: [13, 15],
  d2: [19, 21],
  d3: [13, 15],
  d4: [18, 20],
  d5: [13, 15],
};
/** the doctor sees one online patient about every 15 minutes */
export const MINUTES_PER_SERIAL = 15;

/**
 * Most bookings a doctor takes on one day, online and clinic together. Each
 * doctor sets their own (Profile → Bookings per day); 30 unless they change it.
 */
const dailyLimitByDoctor: Record<string, number> = { d4: 25 };
export const dailyLimitFor = (doctorId: string) => dailyLimitByDoctor[doctorId] ?? 30;
/** demo only: change a doctor's limit (the real limit comes from the doctor's profile) */
export function setDemoDailyLimit(doctorId: string, limit: number) {
  dailyLimitByDoctor[doctorId] = limit;
  emit();
}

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

// small stable hash so the same slots look "already booked" on every visit
function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const booked = new Set<string>();
let lastVideoEmail = 'rakib.ahmed@gmail.com';
let appointments: Appointment[] = [seedAppointment(), seedPastAppointment()];

/** demo: a completed in-person visit 5 days ago, for the after-visit summary and review screens */
function seedPastAppointment(): Appointment {
  const doctor = doctors[2];
  const day = new Date(`${dhakaDay(new Date())}T00:00:00Z`).getTime() - 5 * 86_400_000;
  const startsAt = dhakaTime(new Date(day).toISOString().slice(0, 10), 19, 0);
  return {
    id: 'apt_demo_past',
    doctorId: doctor.id,
    slotId: `${doctor.id}@${startsAt}`,
    startsAt,
    type: 'in_person',
    reason: 'Fever and sore throat',
    patientName: patient.fullName,
    fee: feeFor(doctor, 'in_person'),
    status: 'completed',
    createdAt: startsAt,
  };
}

/** demo: an online follow-up today, serial 4 in the 1–3 PM session (tomorrow if it has ended) */
function seedAppointment(): Appointment {
  const now = new Date();
  const doctor = doctors[0];
  let day = dhakaDay(now);
  if (videoSessionTimes(doctor.id, day).endsAt <= now.toISOString()) day = bookingDays(now)[1];
  const { startsAt, endsAt } = videoSessionTimes(doctor.id, day);
  return {
    id: 'apt_demo1',
    doctorId: doctor.id,
    slotId: `${doctor.id}#${day}`,
    startsAt,
    endsAt,
    serial: 4,
    type: 'video',
    reason: 'Follow-up: blood pressure',
    patientName: patient.fullName,
    fee: feeFor(doctor, 'video'),
    status: 'confirmed',
    createdAt: now.toISOString(),
    videoEmail: 'rakib.ahmed@gmail.com',
  };
}
let hold = null as Hold | null;
const listeners = new Set<() => void>();
let snapshot: { appointments: Appointment[]; hold: Hold | null } = { appointments, hold };
const emit = () => {
  snapshot = { appointments, hold };
  listeners.forEach((l) => l());
};

/** UTC ISO string for a wall-clock time on a Dhaka day (YYYY-MM-DD) */
export function dhakaTime(day: string, hour: number, minute: number) {
  const local = `${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`;
  return new Date(new Date(local).getTime() - DHAKA_OFFSET_MIN * 60_000).toISOString();
}

/** clinic times of a doctor on a Dhaka day, each 30 min, with whether someone has booked it */
function clinicTimes(doctorId: string, day: string) {
  const hours = hoursByDoctor[doctorId] ?? [10, 11, 12];
  return hours.flatMap((h) =>
    [0, 30].map((m) => {
      const startsAt = dhakaTime(day, h, m);
      const id = `${doctorId}@${startsAt}`;
      return { id, startsAt, taken: hash(id) % 3 === 0 || booked.has(id) };
    }),
  );
}

/** bookings the doctor has on a day so far, clinic and online together */
export function dayBookings(doctorId: string, day: string, exceptId?: string) {
  return clinicTimes(doctorId, day).filter((t) => t.taken).length + onlineTaken(doctorId, day, exceptId);
}

/** has the doctor's day reached their daily limit? */
export const dayIsFull = (doctorId: string, day: string, exceptId?: string) => dayBookings(doctorId, day, exceptId) >= dailyLimitFor(doctorId);

/** slots for one doctor on one Dhaka day (YYYY-MM-DD), each 30 min; none are free once the day is full */
export function slotsFor(doctorId: string, day: string, now = new Date()): Slot[] {
  const full = dayIsFull(doctorId, day);
  return clinicTimes(doctorId, day).map(({ id, startsAt, taken }) => {
    const past = new Date(startsAt).getTime() <= now.getTime() + 30 * 60_000;
    return { id, doctorId, startsAt, available: !past && !taken && !full };
  });
}

function videoSessionTimes(doctorId: string, day: string) {
  const [from, to] = videoHoursByDoctor[doctorId] ?? [13, 15];
  return { startsAt: dhakaTime(day, from, 0), endsAt: dhakaTime(day, to, 0) };
}

export type VideoSession = {
  day: string;
  /** the doctor's online hours that day; every patient waits from startsAt */
  startsAt: string;
  endsAt: string;
  /** the doctor's daily limit (clinic and online together) */
  limit: number;
  /** online places this day can still hold at most: the limit minus clinic bookings */
  capacity: number;
  /** serials already given */
  taken: number;
  left: number;
  /** the serial the next booking gets */
  nextSerial: number;
  /** null when bookable, else why not */
  closed: null | 'ended' | 'full';
};

/** active online bookings in this store for a doctor and day (the demo's own patients) */
const ownSerials = (doctorId: string, day: string, exceptId?: string) =>
  appointments.filter(
    (a) => a.type === 'video' && a.doctorId === doctorId && a.status !== 'cancelled' && a.id !== exceptId && dhakaDay(new Date(a.startsAt)) === day,
  );

/**
 * A doctor's online session on a Dhaka day. Patients pick the day and get the
 * next serial; the doctor calls them one by one (the API: POST /appointments
 * { doctorId, date, type: ONLINE }).
 */
export function videoSessionFor(doctorId: string, day: string, now = new Date(), exceptId?: string): VideoSession {
  const { startsAt, endsAt } = videoSessionTimes(doctorId, day);
  const limit = dailyLimitFor(doctorId);
  const clinic = clinicTimes(doctorId, day).filter((t) => t.taken).length;
  const capacity = Math.max(0, limit - clinic);
  const taken = Math.min(capacity, onlineTaken(doctorId, day, exceptId));
  // stop taking serials shortly before the session ends
  const ended = new Date(endsAt).getTime() - MINUTES_PER_SERIAL * 60_000 <= now.getTime();
  return {
    day,
    startsAt,
    endsAt,
    limit,
    capacity,
    taken,
    left: capacity - taken,
    nextSerial: taken + 1,
    closed: ended ? 'ended' : taken >= capacity ? 'full' : null,
  };
}

/**
 * online serials given on a day: other patients' (a stable number per doctor and
 * day, so it looks the same on every visit) or this demo's own, whichever is higher
 */
function onlineTaken(doctorId: string, day: string, exceptId?: string) {
  const others = hash(`${doctorId}#${day}`) % 13;
  const own = ownSerials(doctorId, day, exceptId).reduce((m, a) => Math.max(m, a.serial ?? 0), 0);
  return Math.max(others, own);
}

/** why the patient cannot take a serial with this doctor on this day, or null */
function serialDenial(doctorId: string, day: string, exceptId?: string): string | null {
  const session = videoSessionFor(doctorId, day, new Date(), exceptId);
  if (session.closed === 'ended') return "Today's online session is over. Please choose another date.";
  if (session.closed === 'full') return `This doctor takes ${session.limit} bookings a day and this day is full. Please choose another date.`;
  if (ownSerials(doctorId, day, exceptId).length) return 'You already have a serial with this doctor on this day.';
  return null;
}

export function findSlot(slotId: string) {
  const [doctorId, startsAt] = slotId.split('@');
  if (!doctorId || !startsAt) return null;
  return slotsFor(doctorId, dhakaDay(new Date(startsAt))).find((s) => s.id === slotId) ?? null;
}

export function feeFor(doctor: Doctor, type: ConsultationType) {
  return type === 'video' ? (doctor.videoFee ?? doctor.fee) : doctor.fee;
}

/** free reschedule/cancel until this many hours before the start (readme §3.5: cancellation policy) */
export const CHANGE_CUTOFF_HOURS = 2;

/** can the patient still reschedule or cancel this appointment? (online: until 2 hours before the session starts) */
export function canChange(a: Appointment, now = Date.now()) {
  return a.status === 'confirmed' && new Date(a.startsAt).getTime() - now > CHANGE_CUTOFF_HOURS * 3_600_000;
}

/** when the visit is over for listing purposes: the end of the online session, or 30 min after an in-person start */
export const visitEndsAt = (a: Appointment) => (a.endsAt ? new Date(a.endsAt).getTime() : new Date(a.startsAt).getTime() + 30 * 60_000);

function replace(id: string, patch: (a: Appointment) => Appointment) {
  appointments = appointments.map((a) => (a.id === id ? patch(a) : a));
  emit();
}

/** shared checks for confirming a held slot */
function checkHold(slotId: string): string | null {
  if (!hold || hold.slotId !== slotId) return 'Your slot hold was released. Please pick a time again.';
  if (Date.now() > hold.expiresAt) {
    hold = null;
    emit();
    return `Your ${HOLD_MINUTES}-minute hold expired. Please pick a time again.`;
  }
  const slot = findSlot(slotId);
  if (slot && dayIsFull(slot.doctorId, dhakaDay(new Date(slot.startsAt)))) {
    return `This doctor takes ${dailyLimitFor(slot.doctorId)} bookings a day and this day is full. Please choose another date.`;
  }
  if (!slot || !slot.available) return 'This time is no longer available. Please pick another slot.';
  return null;
}

export const appointmentsStore = {
  get: () => snapshot,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** hold a slot for HOLD_MINUTES; returns an error message, or null */
  holdSlot: (slotId: string): string | null => {
    const slot = findSlot(slotId);
    if (!slot || !slot.available) return 'This time was just taken. Please pick another slot.';
    hold = { slotId, expiresAt: Date.now() + HOLD_MINUTES * 60_000 };
    emit();
    return null;
  },
  releaseHold: () => {
    if (!hold) return;
    hold = null;
    emit();
  },
  /** take the day's next serial for an online visit. Returns the appointment, or an error message. */
  bookSerial: (input: {
    doctorId: string;
    day: string;
    reason: string;
    patientName: string;
    videoEmail: string;
  }): Appointment | string => {
    if (!input.videoEmail) return 'Add the Google account email for the video call.';
    const doctor = doctors.find((d) => d.id === input.doctorId);
    if (!doctor?.video) return 'This doctor sees patients in person only.';
    const denial = serialDenial(doctor.id, input.day);
    if (denial) return denial;
    const session = videoSessionFor(doctor.id, input.day);
    const appointment: Appointment = {
      id: `apt_${Date.now().toString(36)}`,
      doctorId: doctor.id,
      slotId: `${doctor.id}#${input.day}`,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      serial: session.nextSerial,
      type: 'video',
      reason: input.reason.trim(),
      patientName: input.patientName,
      fee: feeFor(doctor, 'video'),
      status: 'confirmed',
      createdAt: new Date().toISOString(),
      videoEmail: input.videoEmail,
    };
    lastVideoEmail = input.videoEmail;
    appointments = [appointment, ...appointments];
    hold = null;
    emit();
    return appointment;
  },
  /** confirm the held slot (in-person). Returns the appointment, or an error message. */
  book: (input: {
    doctorId: string;
    slotId: string;
    type: ConsultationType;
    reason: string;
    patientName: string;
    /** required for video */
    videoEmail?: string;
  }): Appointment | string => {
    if (input.type === 'video' && !input.videoEmail) return 'Add the Google account email for the video call.';
    const err = checkHold(input.slotId);
    if (err) return err;
    const doctor = doctors.find((d) => d.id === input.doctorId);
    const slot = findSlot(input.slotId);
    if (!doctor || !slot || !slot.available) return 'This time is no longer available. Please pick another slot.';

    const appointment: Appointment = {
      id: `apt_${Date.now().toString(36)}`,
      doctorId: doctor.id,
      slotId: slot.id,
      startsAt: slot.startsAt,
      type: input.type,
      reason: input.reason.trim(),
      patientName: input.patientName,
      fee: feeFor(doctor, input.type),
      status: 'confirmed',
      createdAt: new Date().toISOString(),
      ...(input.type === 'video' ? { videoEmail: input.videoEmail } : {}),
    };
    if (input.videoEmail) lastVideoEmail = input.videoEmail;
    booked.add(slot.id);
    appointments = [appointment, ...appointments];
    hold = null;
    emit();
    return appointment;
  },
  /** move a confirmed appointment to the held slot (same doctor). Returns the updated appointment, or an error. */
  /** move to another held slot (in-person) or another day's queue (video, a new serial at the end). */
  reschedule: (id: string, to: { slotId: string } | { day: string }, type: ConsultationType, videoEmail?: string): Appointment | string => {
    const current = appointments.find((a) => a.id === id);
    if (!current || !canChange(current)) return `Changes are only possible up to ${CHANGE_CUTOFF_HOURS} hours before the appointment.`;
    const email = videoEmail ?? current.videoEmail;
    if (type === 'video' && !email) return 'Add the Google account email for the video call.';
    const doctor = doctors.find((d) => d.id === current.doctorId)!;
    let place: Pick<Appointment, 'slotId' | 'startsAt' | 'endsAt' | 'serial'>;
    if ('day' in to) {
      if (type !== 'video') return 'Pick a time for a clinic visit.';
      if (current.type === 'video' && dhakaDay(new Date(current.startsAt)) === to.day) return 'Choose a different date.';
      const denial = serialDenial(doctor.id, to.day, current.id);
      if (denial) return denial;
      const session = videoSessionFor(doctor.id, to.day, new Date(), current.id);
      place = { slotId: `${doctor.id}#${to.day}`, startsAt: session.startsAt, endsAt: session.endsAt, serial: session.nextSerial };
    } else {
      const err = checkHold(to.slotId);
      if (err) return err;
      const slot = findSlot(to.slotId)!;
      booked.add(slot.id);
      place = { slotId: slot.id, startsAt: slot.startsAt, endsAt: undefined, serial: undefined };
    }
    booked.delete(current.slotId);
    hold = null;
    const updated: Appointment = {
      ...current,
      ...place,
      type,
      fee: feeFor(doctor, type),
      rescheduledFrom: current.startsAt,
      videoEmail: type === 'video' ? email : undefined,
    };
    if (videoEmail) lastVideoEmail = videoEmail;
    replace(id, () => updated);
    return updated;
  },
  /** cancel and free the slot. Returns an error message, or null. */
  cancel: (id: string, reason: string): string | null => {
    const current = appointments.find((a) => a.id === id);
    if (!current || !canChange(current)) return `Cancelling is only possible up to ${CHANGE_CUTOFF_HOURS} hours before the appointment.`;
    booked.delete(current.slotId);
    replace(id, (a) => ({ ...a, status: 'cancelled', cancelledAt: new Date().toISOString(), cancelReason: reason }));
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

/** confirmed appointments that have not ended yet (30 min visits), soonest first */
export function upcomingAppointments(list: Appointment[], now = Date.now()) {
  return list
    .filter((a) => a.status === 'confirmed' && visitEndsAt(a) > now)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
}

export function useAppointments() {
  return useSyncExternalStore(appointmentsStore.subscribe, appointmentsStore.get, appointmentsStore.get);
}

// ---- display helpers (always Dhaka time) ----

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, ...opts });
const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' });

export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
/** the time part of an appointment: "5:30 PM", or for an online visit booked by day "Serial 4 · from 1:00 PM" */
export const whenLabel = (a: Appointment) =>
  a.type === 'video' && a.serial ? `Serial ${a.serial} · from ${formatTime(a.startsAt)}` : formatTime(a.startsAt);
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
