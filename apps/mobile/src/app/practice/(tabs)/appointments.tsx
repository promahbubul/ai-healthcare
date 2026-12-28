import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Card, Divider, SegmentedButtons } from 'react-native-paper';

import { AppointmentRow } from '@/components/practice/appointment-row';
import { EmptyState, ErrorNotice, LoadingState } from '@/components/request-state';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { useAppTheme } from '@/hooks/use-app-theme';
import { practiceApi } from '@/lib/api/practice';
import type { DoctorAppointment } from '@/lib/api/practice-types';
import { dhakaDay, relativeDay } from '@/lib/appointments-store';
import { useOnFocus } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';

type Scope = 'upcoming' | 'past';

/** All the doctor's appointments, grouped by day. */
export default function AppointmentsScreen() {
  const { colors } = useAppTheme();
  const [scope, setScope] = useState<Scope>('upcoming');
  const list = useRequest(practiceApi.appointments);
  const { run } = list;
  const load = useCallback(() => run({ scope }), [run, scope]);
  useOnFocus(load);

  const groups = groupByDay(list.data?.items ?? []);

  return (
    <Screen title="Appointments" subtitle="Bangladesh time">
      <SegmentedButtons
        value={scope}
        onValueChange={(v) => setScope(v as Scope)}
        buttons={[
          { value: 'upcoming', label: 'Upcoming', icon: 'calendar-arrow-right' },
          { value: 'past', label: 'Past', icon: 'history' },
        ]}
      />
      {list.loading && !list.data ? <LoadingState label="Loading appointments…" /> : null}
      {list.error ? <ErrorNotice message={list.error} onRetry={() => void load()} /> : null}
      {list.data && !groups.length ? (
        <EmptyState
          icon="calendar-blank-outline"
          title={scope === 'upcoming' ? 'No upcoming appointments' : 'No past appointments'}
          body={scope === 'upcoming' ? 'Bookings appear here. Check your availability so patients can find a time.' : undefined}
        />
      ) : null}
      {groups.map(([day, items]) => (
        <View key={day}>
          <SectionHeader title={`${relativeDay(items[0].startsAt)} (${items.length})`} />
          <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
            {items.map((a, i) => (
              <View key={a.id}>
                {i ? <Divider /> : null}
                <AppointmentRow appointment={a} />
              </View>
            ))}
          </Card>
        </View>
      ))}
    </Screen>
  );
}

function groupByDay(items: DoctorAppointment[]) {
  const map = new Map<string, DoctorAppointment[]>();
  for (const a of items) {
    const day = dhakaDay(new Date(a.startsAt));
    map.set(day, [...(map.get(day) ?? []), a]);
  }
  return [...map.entries()];
}
