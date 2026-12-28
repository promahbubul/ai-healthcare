import { router, useLocalSearchParams, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Card, Divider, List, Text } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { EmptyState, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError } from '@/lib/api/client';
import { practiceApi } from '@/lib/api/practice';
import type { DataSource, PatientChart } from '@/lib/api/practice-types';
import { formatDate } from '@/lib/appointments-store';
import { APPT_STATUS, patientLine, typeLabel, whenLabel } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

const SOURCE: Record<DataSource, string> = {
  PATIENT_REPORTED: 'Patient-reported',
  CLINICIAN_ENTERED: 'Doctor-entered',
  DEVICE: 'From a device',
  IMPORTED: 'Imported',
};

const METRIC_NAME: Record<string, string> = {
  BLOOD_PRESSURE: 'Blood pressure',
  BLOOD_GLUCOSE: 'Blood sugar',
  WEIGHT: 'Weight',
  PULSE: 'Heart rate',
  TEMPERATURE: 'Temperature',
  SPO2: 'Oxygen (SpO₂)',
};

type Event = { key: string; at: string; icon: IconName; title: string; body: string | null; href: string | null };

/** Merge visits and prescriptions into one newest-first timeline. */
function timeline(c: PatientChart): Event[] {
  const visits: Event[] = c.visits.map((v) => ({
    key: v.id,
    at: v.startsAt,
    icon: v.type === 'ONLINE' ? 'video-outline' : 'hospital-building',
    title: `${typeLabel(v.type)} visit · ${APPT_STATUS[v.status].label}`,
    body: v.reason,
    href: `/practice/appointment/${v.id}`,
  }));
  const rx: Event[] = c.prescriptions.map((p) => ({
    key: p.id,
    at: p.issuedAt,
    icon: 'prescription',
    title: `Prescription${p.status === 'CANCELLED' ? ' (cancelled)' : ''} · ${p.itemCount} medicine${p.itemCount === 1 ? '' : 's'}`,
    body: p.diagnosis,
    href: null,
  }));
  return [...visits, ...rx].sort((a, b) => b.at.localeCompare(a.at));
}

/** One patient's chart, for the doctor. Opens only around a visit (backend rule). */
export default function PatientChartScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const chart = useRequest(practiceApi.patientChart, { auto: [id], deps: [id] });

  if (chart.loading) {
    return (
      <SubScreen>
        <LoadingState label="Loading chart…" />
      </SubScreen>
    );
  }
  if (!chart.data) {
    const closed = chart.rawError instanceof ApiError && chart.rawError.code === 'NO_CARE_RELATIONSHIP';
    return (
      <SubScreen>
        {closed ? (
          <EmptyState
            icon="lock-clock"
            title="Chart not open right now"
            body="To protect patient privacy, a chart opens from 24 hours before a confirmed visit, during it, and for 7 days after it."
          />
        ) : (
          <ErrorNotice message={chart.error ?? 'Could not load the chart.'} onRetry={() => void chart.run(id)} />
        )}
      </SubScreen>
    );
  }

  const c = chart.data;
  const events = timeline(c);

  return (
    <SubScreen>
      <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
        <Card.Content style={styles.gap}>
          <Text variant="titleLarge" style={styles.bold}>
            {c.patient.fullName}
          </Text>
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {[patientLine(c.patient), c.patient.bloodGroup ? `Blood group ${c.patient.bloodGroup}${c.patient.bloodGroupVerified ? '' : ' (patient-reported)'}` : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            Your viewing is recorded in the audit log.
          </Text>
        </Card.Content>
      </Card>

      <View style={[styles.banner, { backgroundColor: c.allergies.length ? colors.warningContainer : colors.surfaceVariant }]}>
        <Icon name="alert" size={20} color={c.allergies.length ? colors.onWarning : colors.onSurfaceVariant} />
        <View style={styles.flex}>
          <Text variant="titleSmall">Allergies</Text>
          {c.allergies.length ? (
            c.allergies.map((a) => (
              <Text key={a.id} variant="bodyMedium">
                {a.allergen}
                {a.reaction ? ` – ${a.reaction}` : ''}
                {a.severity !== 'UNKNOWN' ? ` (${a.severity.toLowerCase()})` : ''} · {SOURCE[a.source]}
              </Text>
            ))
          ) : (
            <Text variant="bodyMedium">None recorded. Ask the patient.</Text>
          )}
        </View>
      </View>

      <Group label="Conditions">
        {c.conditions.length ? (
          c.conditions.map((x, i) => (
            <View key={x.id}>
              {i ? <Divider /> : null}
              <List.Item
                title={x.conditionName}
                description={`${x.status === 'ACTIVE' ? 'Active' : x.status === 'RESOLVED' ? 'Resolved' : 'Status unknown'} · ${SOURCE[x.source]} · ${formatDate(x.recordedAt)}`}
                left={(p) => <List.Icon {...p} icon="clipboard-pulse-outline" />}
              />
            </View>
          ))
        ) : (
          <List.Item title="None recorded" left={(p) => <List.Icon {...p} icon="clipboard-outline" />} />
        )}
      </Group>

      <Group label="Current medicines">
        {c.medications.length ? (
          c.medications.map((m, i) => (
            <View key={m.id}>
              {i ? <Divider /> : null}
              <List.Item
                title={[m.medicationName, m.strength].filter(Boolean).join(' ')}
                description={[m.instructions, SOURCE[m.source]].filter(Boolean).join(' · ')}
                descriptionNumberOfLines={2}
                left={(p) => <List.Icon {...p} icon="pill" />}
              />
            </View>
          ))
        ) : (
          <List.Item title="None recorded" left={(p) => <List.Icon {...p} icon="pill" />} />
        )}
      </Group>

      {c.latestMetrics.length ? (
        <Group label="Latest readings">
          {c.latestMetrics.map((m, i) =>
            m.latest ? (
              <View key={m.type}>
                {i ? <Divider /> : null}
                <List.Item
                  title={`${m.latest.value}${m.latest.value2 !== null ? `/${m.latest.value2}` : ''} ${m.latest.unit}`}
                  description={`${METRIC_NAME[m.type] ?? m.type} · ${whenLabel(m.latest.measuredAt)}`}
                  left={(p) => <List.Icon {...p} icon="heart-pulse" />}
                />
              </View>
            ) : null,
          )}
        </Group>
      ) : null}

      {c.sharedRecords ? (
        <View style={[styles.banner, { backgroundColor: colors.surfaceVariant }]}>
          <Icon name="folder-account-outline" size={20} color={colors.primary} />
          <Text variant="bodyMedium" style={styles.flex}>
            The patient shared {c.sharedRecords} record{c.sharedRecords === 1 ? '' : 's'} with you.
          </Text>
        </View>
      ) : null}

      <Group label="Timeline with you">
        {events.length ? (
          events.map((e, i) => (
            <View key={e.key}>
              {i ? <Divider /> : null}
              <List.Item
                title={e.title}
                description={[formatDate(e.at), e.body].filter(Boolean).join('\n')}
                descriptionNumberOfLines={3}
                left={(p) => <List.Icon {...p} icon={e.icon} color={colors.primary} />}
                right={e.href ? (p) => <List.Icon {...p} icon="chevron-right" /> : undefined}
                onPress={e.href ? () => router.push(e.href as Href) : undefined}
              />
            </View>
          ))
        ) : (
          <List.Item title="No visits yet" left={(p) => <List.Icon {...p} icon="calendar-blank-outline" />} />
        )}
      </Group>

      <StatusPill tone="neutral" label="Only visits and prescriptions with you are shown" icon="information" />
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  bold: { fontWeight: '700' },
  gap: { gap: spacing.xs },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});
