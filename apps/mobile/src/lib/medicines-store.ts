import { apiRequest, errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { authStore, currentMedications } from '@/lib/auth-store';
import { dhakaDay } from '@/lib/appointments-store';
import type { Medication } from '@/lib/mock-data';

/**
 * "My medicines", their daily reminders and today's doses.
 *
 * The backend keeps these apart: the medicines the patient takes
 * (/patients/me/medications) and a reminder per medicine with a time
 * (/medication-reminders, whose doses are marked taken or skipped). Here they
 * are one list, joined by name; it lands in the auth store's medications so
 * Home, reminders and the medicine check all read the same list.
 * Demo: the list lives on the device only.
 */

type ApiMedication = { id: string; medicationName: string; strength: string | null; instructions: string | null; status: string };
type ApiReminder = { id: string; label: string; reminderTime: string; enabled: boolean };
type ApiDose = { reminderId: string; status: 'UPCOMING' | 'DUE' | 'TAKEN' | 'SKIPPED' | 'MISSED'; canLog: boolean };

const enc = encodeURIComponent;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "08:30" ↔ "8:30 AM" */
export function to24h(time: string) {
  const m = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}
function to12h(hhmm: string) {
  const [h, min] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(min).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

let loaded = false;

async function load() {
  const [meds, reminders, schedule] = await Promise.all([
    apiRequest<ApiMedication[]>('GET', '/patients/me/medications'),
    apiRequest<ApiReminder[]>('GET', '/medication-reminders'),
    apiRequest<{ doses: ApiDose[] }>('GET', `/medication-reminders/schedule?date=${dhakaDay(new Date())}`),
  ]);
  const doseOf = (id?: string) => schedule.doses.find((d) => d.reminderId === id);
  const used = new Set<string>();
  const list: Medication[] = meds
    .filter((m) => m.status === 'ACTIVE')
    .map((m) => {
      const r = reminders.find((x) => !used.has(x.id) && same(x.label, m.medicationName));
      if (r) used.add(r.id);
      const dose = doseOf(r?.id);
      return {
        id: m.id,
        name: m.medicationName,
        dose: m.strength ?? '',
        time: r ? to12h(r.reminderTime) : '',
        taken: dose?.status === 'TAKEN',
        ...(r ? { reminderId: r.id, reminderOn: r.enabled, canLog: !!dose?.canLog } : {}),
      };
    });
  // reminders without a medicine in the list (e.g. set from a prescription): show them too
  for (const r of reminders) {
    if (used.has(r.id)) continue;
    const dose = doseOf(r.id);
    list.push({ id: `rem:${r.id}`, name: r.label, dose: '', time: to12h(r.reminderTime), taken: dose?.status === 'TAKEN', reminderId: r.id, reminderOn: r.enabled, canLog: !!dose?.canLog });
  }
  list.sort((a, b) => (to24h(a.time) ?? '99').localeCompare(to24h(b.time) ?? '99'));
  loaded = true;
  authStore.setMedications(list);
}

if (!USE_MOCK_API) {
  let signedInAs: string | null = null;
  const check = () => {
    const { server, role } = authStore.get();
    const who = server && role === 'patient' && server.patient ? server.me.id : null;
    if (who === signedInAs) return;
    signedInAs = who;
    loaded = false;
    if (who) void load().catch(() => undefined);
  };
  authStore.subscribe(check);
  check();
}

const put = (list: Medication[]) => authStore.setMedications(list);

export const medicinesStore = {
  /** fetch again (pull to refresh, a new day) */
  reload: async (): Promise<string | null> => {
    if (USE_MOCK_API) return null;
    try {
      await load();
      return null;
    } catch (err) {
      return errorMessage(err);
    }
  },
  loaded: () => USE_MOCK_API || loaded,
  /** add a medicine; with a time it also gets a daily reminder. Resolves to an error message, or null. */
  add: async (input: { name: string; dose: string; time: string }): Promise<string | null> => {
    if (USE_MOCK_API) {
      put([...currentMedications(), { id: `m_${Date.now().toString(36)}`, ...input, taken: false }]);
      return null;
    }
    try {
      const med = await apiRequest<ApiMedication>('POST', '/patients/me/medications', {
        medicationName: input.name,
        ...(input.dose ? { strength: input.dose.slice(0, 100) } : {}),
      });
      const at = input.time ? to24h(input.time) : null;
      let reminder: ApiReminder | null = null;
      if (at) reminder = await apiRequest<ApiReminder>('POST', '/medication-reminders', { label: input.name, reminderTime: at, timezone: 'Asia/Dhaka' });
      put([
        ...currentMedications(),
        { id: med.id, name: med.medicationName, dose: med.strength ?? '', time: input.time, taken: false, ...(reminder ? { reminderId: reminder.id, reminderOn: true, canLog: false } : {}) },
      ]);
      // today's dose window comes from the server
      void load().catch(() => undefined);
      return null;
    } catch (err) {
      void load().catch(() => undefined);
      return errorMessage(err);
    }
  },
  remove: async (med: Medication): Promise<string | null> => {
    if (!USE_MOCK_API) {
      try {
        if (!med.id.startsWith('rem:')) await apiRequest<void>('DELETE', `/patients/me/medications/${enc(med.id)}`);
        if (med.reminderId) await apiRequest<void>('DELETE', `/medication-reminders/${enc(med.reminderId)}`);
      } catch (err) {
        return errorMessage(err);
      }
    }
    put(currentMedications().filter((m) => m.id !== med.id));
    return null;
  },
  /** mark today's dose taken (or not). Resolves to an error message, or null. */
  setTaken: async (med: Medication, taken: boolean): Promise<string | null> => {
    const apply = () => put(currentMedications().map((m) => (m.id === med.id ? { ...m, taken } : m)));
    if (USE_MOCK_API) {
      apply();
      return null;
    }
    if (!med.reminderId) {
      // no time set: nothing is scheduled on the server, so the tick stays on this phone
      apply();
      return null;
    }
    try {
      await apiRequest('POST', `/medication-reminders/${enc(med.reminderId)}/logs`, { date: dhakaDay(new Date()), status: taken ? 'TAKEN' : 'SKIPPED' });
      apply();
      return null;
    } catch (err) {
      return errorMessage(err);
    }
  },
  /** turn a daily reminder on or off */
  setReminderOn: async (med: Medication, on: boolean): Promise<string | null> => {
    const apply = () => put(currentMedications().map((m) => (m.id === med.id ? { ...m, reminderOn: on } : m)));
    if (USE_MOCK_API || !med.reminderId) {
      apply();
      return null;
    }
    try {
      await apiRequest('PATCH', `/medication-reminders/${enc(med.reminderId)}`, { enabled: on });
      apply();
      return null;
    } catch (err) {
      return errorMessage(err);
    }
  },
};
