import { router, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Card, Divider, List, Searchbar, Text } from 'react-native-paper';

import { EmptyState, ErrorNotice, LoadingState } from '@/components/request-state';
import { Screen } from '@/components/screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { practiceApi } from '@/lib/api/practice';
import { formatDate } from '@/lib/appointments-store';
import { patientLine, useOnFocus, whenLabel } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';

/** Patients the doctor has seen or will see. Names and dates only; the chart opens per patient. */
export default function PatientsScreen() {
  const { colors } = useAppTheme();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const list = useRequest(practiceApi.patients);
  const { run } = list;
  const load = useCallback(() => run(query || undefined), [run, query]);
  useOnFocus(load);

  // search after a short pause in typing
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const items = list.data?.items ?? [];

  return (
    <Screen title="Patients" subtitle="People with an appointment with you">
      <Searchbar placeholder="Search by name" value={q} onChangeText={setQ} />
      {list.loading && !list.data ? <LoadingState label="Loading patients…" /> : null}
      {list.error ? <ErrorNotice message={list.error} onRetry={() => void load()} /> : null}
      {list.data && !items.length ? (
        <EmptyState icon="account-search-outline" title={query ? 'No patient with that name' : 'No patients yet'} />
      ) : null}
      {items.length ? (
        <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
          {items.map((p, i) => (
            <View key={p.id}>
              {i ? <Divider /> : null}
              <List.Item
                title={p.fullName}
                description={[
                  patientLine(p),
                  p.nextVisitAt ? `Next: ${whenLabel(p.nextVisitAt)}` : p.lastVisitAt ? `Last: ${formatDate(p.lastVisitAt)}` : null,
                ]
                  .filter(Boolean)
                  .join('\n')}
                descriptionNumberOfLines={2}
                left={(lp) => <List.Icon {...lp} icon="account-outline" color={colors.primary} />}
                right={(rp) => <List.Icon {...rp} icon="chevron-right" />}
                onPress={() => router.push(`/practice/patient/${p.id}` as Href)}
              />
            </View>
          ))}
        </Card>
      ) : null}
      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant, textAlign: 'center' }}>
        A patient’s chart opens from 24 hours before a visit until 7 days after it.
      </Text>
    </Screen>
  );
}
