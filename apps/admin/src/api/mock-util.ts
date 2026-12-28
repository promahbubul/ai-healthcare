/** Shared pieces of the demo API: timing, dates, the signed-in admin and the audit log. */
import type { AdminSession, AuditLog } from './types';

export const wait = (ms = 350) => new Promise((r) => setTimeout(r, ms));
export const DAY = 86_400_000;
export const HOUR = 3_600_000;
export const now = Date.now();
export const iso = (msAgo: number) => new Date(now - msAgo).toISOString();
export const clone = <T,>(x: T): T => structuredClone(x);
export const notFound = (what: string) => new Error(`${what} not found`);
export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

let session: AdminSession | null = null;
export const setSession = (s: AdminSession | null) => {
  session = s;
};
export const actor = () => session?.name ?? 'Admin';

export const audit: AuditLog[] = [
  { id: 'al3', at: iso(4 * DAY), actor: 'Shapla Admin', action: 'review.hidden', target: 'Review rv5', detail: 'Personal data of the doctor.', ip: '103.112.4.20' },
  { id: 'al2', at: iso(5 * DAY), actor: 'Shapla Admin', action: 'doctor.verify.approved', target: 'Dr. Mitu Akter', detail: 'Certificate checked against BMDC website manually.', ip: '103.112.4.20' },
  { id: 'al1', at: iso(8 * DAY), actor: 'Shapla Admin', action: 'doctor.verify.rejected', target: 'Dr. Arif Karim', detail: 'Certificate belongs to a different doctor.', ip: '103.112.4.20' },
];
export const log = (action: string, target: string, detail: string) =>
  audit.unshift({ id: newId('al'), at: new Date().toISOString(), actor: actor(), action, target, detail, ip: '127.0.0.1 (demo)' });
