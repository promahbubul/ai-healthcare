import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, Chip, IconButton, Searchbar, Text } from 'react-native-paper';

import { DoctorCard } from '@/components/doctor-card';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { apiRequest, errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { doctorsStore } from '@/lib/doctors-store';
import { doctors, specialties as demoSpecialties, type Doctor } from '@/lib/mock-data';
import { spacing } from '@/theme';

export default function DoctorsScreen() {
  const { colors } = useAppTheme();
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('All');
  const remote = useRemoteDoctors(query, specialty);
  const specialties = remote.specialties;

  const demoResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    return doctors.filter(
      (d) =>
        (specialty === 'All' || d.specialty === specialty) &&
        (!q || d.name.toLowerCase().includes(q) || d.specialty.toLowerCase().includes(q) || d.hospital.toLowerCase().includes(q)),
    );
  }, [query, specialty]);
  const results = USE_MOCK_API ? demoResults : remote.doctors;

  return (
    <Screen
      title="Find a doctor"
      subtitle="Verified BMDC-registered doctors"
      headerRight={
        <IconButton icon="tune-variant" mode="contained-tonal" accessibilityLabel="Filters" onPress={() => router.push('/care/match')} />
      }>
      <Searchbar
        placeholder="Doctor, specialty or hospital"
        value={query}
        onChangeText={setQuery}
        style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant }}
        elevation={0}
      />

      <Card mode="contained" style={{ backgroundColor: colors.primaryContainer }} onPress={() => router.push('/care/match')}>
        <Card.Content style={styles.help}>
          <Icon name="account-question-outline" size={28} color={colors.onPrimaryContainer} />
          <View style={styles.flex}>
            <Text variant="titleSmall" style={{ color: colors.onPrimaryContainer }}>
              Not sure who to see?
            </Text>
            <Text variant="bodySmall" style={{ color: colors.onPrimaryContainer }}>
              Tell us what you need and we suggest the right doctors.
            </Text>
          </View>
          <Icon name="chevron-right" size={22} color={colors.onPrimaryContainer} />
        </Card.Content>
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipRow}>
        {specialties.map((s) => (
          <Chip
            key={s}
            selected={specialty === s}
            showSelectedCheck={false}
            mode={specialty === s ? 'flat' : 'outlined'}
            onPress={() => setSpecialty(s)}
            style={specialty === s ? { backgroundColor: colors.primaryContainer } : { backgroundColor: colors.surface }}
            textStyle={specialty === s ? { color: colors.onPrimaryContainer } : undefined}
            accessibilityState={{ selected: specialty === s }}>
            {s}
          </Chip>
        ))}
      </ScrollView>

      <View style={styles.list}>
        {remote.loading ? (
          <ActivityIndicator style={styles.empty} />
        ) : remote.error ? (
          <View style={styles.empty}>
            <Text variant="bodyMedium">{remote.error}</Text>
            <Button onPress={remote.retry}>Try again</Button>
          </View>
        ) : (
          <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
            {results.length} {results.length === 1 ? 'doctor' : 'doctors'} available
          </Text>
        )}
        {results.map((d) => (
          <DoctorCard
            key={d.id}
            doctor={d}
            onPress={() => router.push({ pathname: '/doctor/[id]', params: { id: d.id } })}
            onBook={() => router.push({ pathname: '/doctor/book', params: { id: d.id } })}
          />
        ))}
        {results.length === 0 && !remote.loading && !remote.error ? (
          <View style={styles.empty}>
            <Icon name="account-search-outline" size={40} color={colors.onSurfaceVariant} />
            <Text variant="titleSmall">No doctors match your search</Text>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant, textAlign: 'center' }}>
              Try another specialty or clear the search.
            </Text>
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

/**
 * Real API: GET /specialties for the chips, and GET /doctors for the list (the search
 * waits until typing pauses). The demo filters the sample doctors instead.
 */
function useRemoteDoctors(query: string, specialty: string) {
  const [names, setNames] = useState<{ id: string; name: string }[]>([]);
  const [list, setList] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(!USE_MOCK_API);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (USE_MOCK_API) return;
    apiRequest<{ id: string; name: string }[]>('GET', '/specialties').then(setNames, () => undefined);
  }, []);

  const specialtyId = names.find((s) => s.name === specialty)?.id;
  useEffect(() => {
    if (USE_MOCK_API) return;
    let live = true;
    const timer = setTimeout(
      () => {
        setLoading(true);
        setError(null);
        doctorsStore.search(query, specialtyId).then(
          (found) => {
            if (!live) return;
            setList(found);
            setLoading(false);
          },
          (err: unknown) => {
            if (!live) return;
            setError(errorMessage(err));
            setLoading(false);
          },
        );
      },
      query ? 350 : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, specialtyId, attempt]);

  return {
    specialties: USE_MOCK_API ? demoSpecialties : ['All', ...names.map((s) => s.name)],
    doctors: list,
    loading: !USE_MOCK_API && loading,
    error: USE_MOCK_API ? null : error,
    retry: () => setAttempt((n) => n + 1),
  };
}

const styles = StyleSheet.create({
  chipRow: { marginHorizontal: -spacing.lg, marginTop: -spacing.sm },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  list: { gap: spacing.md, marginTop: -spacing.sm },
  flex: { flex: 1 },
  help: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
});
