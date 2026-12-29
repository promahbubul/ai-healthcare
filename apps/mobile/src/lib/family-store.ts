import { useSyncExternalStore } from 'react';

import { apiRequest, errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { authStore } from '@/lib/auth-store';
import { familyMembers as demoMembers, type FamilyMember } from '@/lib/mock-data';

/**
 * Family members the account holder books for. Real API: GET/POST/DELETE
 * /patients/me/family; demo: the sample family, changed in memory.
 */

type ApiMember = { id: string; fullName: string; relation: string; dateOfBirth: string | null; sex: string | null };

function ageFrom(iso: string | null) {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}

const fromApi = (m: ApiMember): FamilyMember => ({ id: m.id, name: m.fullName, relation: m.relation, age: ageFrom(m.dateOfBirth) });

let members: FamilyMember[] = USE_MOCK_API ? demoMembers : [];
let snapshot = { members, loading: false, error: null as string | null };
const listeners = new Set<() => void>();
const emit = (patch: Partial<Omit<typeof snapshot, 'members'>> = {}) => {
  snapshot = { ...snapshot, ...patch, members };
  listeners.forEach((l) => l());
};

async function load() {
  emit({ loading: true, error: null });
  try {
    members = (await apiRequest<ApiMember[]>('GET', '/patients/me/family')).map(fromApi);
    emit({ loading: false });
  } catch (err) {
    emit({ loading: false, error: errorMessage(err) });
  }
}

if (!USE_MOCK_API) {
  let signedInAs: string | null = null;
  authStore.subscribe(() => {
    const { server, role } = authStore.get();
    const who = server && role === 'patient' && server.patient ? server.me.id : null;
    if (who === signedInAs) return;
    signedInAs = who;
    members = [];
    emit();
    if (who) void load();
  });
}

/** DD/MM/YYYY → YYYY-MM-DD */
const toIso = (dmy: string) => {
  const [d, m, y] = dmy.split('/');
  return `${y}-${m}-${d}`;
};

export const familyStore = {
  get: () => snapshot,
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  reload: load,
  /** resolves to an error message, or null when added */
  add: async (input: { name: string; relation: string; dob: string }): Promise<string | null> => {
    if (USE_MOCK_API) {
      members = [...members, { id: `f${Date.now()}`, name: input.name, relation: input.relation, age: ageFrom(toIso(input.dob)) }];
      emit();
      return null;
    }
    try {
      const created = await apiRequest<ApiMember>('POST', '/patients/me/family', {
        fullName: input.name,
        relation: input.relation,
        dateOfBirth: toIso(input.dob),
      });
      members = [...members, fromApi(created)];
      emit();
      return null;
    } catch (err) {
      return errorMessage(err);
    }
  },
  /** resolves to an error message, or null when removed (not possible while they have an upcoming visit) */
  remove: async (id: string): Promise<string | null> => {
    if (!USE_MOCK_API) {
      try {
        await apiRequest<void>('DELETE', `/patients/me/family/${encodeURIComponent(id)}`);
      } catch (err) {
        return errorMessage(err);
      }
    }
    members = members.filter((m) => m.id !== id);
    emit();
    return null;
  },
};

export function useFamily() {
  return useSyncExternalStore(familyStore.subscribe, familyStore.get, familyStore.get);
}
