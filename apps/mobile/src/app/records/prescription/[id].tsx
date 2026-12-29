import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, Text } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { recordsStore, shortDate, useRecords } from '@/lib/records-store';
import { radius, spacing } from '@/theme';

/** A prescription a doctor issued in the app, as the patient sees it. */
export default function PrescriptionScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { prescriptions } = useRecords();
  const rx = prescriptions.find((p) => p.id === id);
  const [loading, setLoading] = useState(!rx);
  const [error, setError] = useState<string | null>(null);

  // always read it fresh: the doctor may have cancelled it since the list loaded
  useEffect(() => {
    if (!id) return;
    void recordsStore.prescription(id).then((res) => {
      setLoading(false);
      if (typeof res === 'string') setError(res);
    });
  }, [id]);

  if (!rx) {
    return (
      <SubScreen>
        {loading ? (
          <ActivityIndicator style={styles.missing} />
        ) : (
          <View style={styles.missing}>
            <Icon name="file-question-outline" size={44} color={colors.onSurfaceVariant} />
            <Text variant="titleMedium">{error ?? 'Prescription not found'}</Text>
            <Button mode="contained" onPress={() => router.back()}>
              Go back
            </Button>
          </View>
        )}
      </SubScreen>
    );
  }

  const cancelled = rx.status === 'CANCELLED';

  return (
    <SubScreen
      footer={
        rx.appointmentId ? (
          <Button mode="outlined" icon="calendar-text-outline" onPress={() => router.push({ pathname: '/appointment/[id]', params: { id: rx.appointmentId! } })}>
            See the appointment
          </Button>
        ) : undefined
      }>
      <View style={styles.head}>
        <Text variant="headlineSmall" style={styles.bold}>
          {rx.doctor.fullName}
        </Text>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {[rx.doctor.specialties[0], rx.doctor.registrationNumber ? `BMDC ${rx.doctor.registrationNumber}` : null].filter(Boolean).join(' · ')}
        </Text>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          {`For ${rx.patient.fullName}${rx.patient.age !== null ? `, ${rx.patient.age} yrs` : ''} · ${shortDate(rx.issuedAt)}`}
        </Text>
      </View>

      {cancelled ? (
        <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
          <Icon name="close-circle-outline" size={20} color={colors.onErrorContainer} />
          <Text variant="bodyMedium" style={[styles.flex, { color: colors.onErrorContainer }]}>
            {`The doctor cancelled this prescription${rx.cancelledAt ? ` on ${shortDate(rx.cancelledAt)}` : ''}. Do not follow it.${rx.cancellationReason ? ` Reason: ${rx.cancellationReason}` : ''}`}
          </Text>
        </View>
      ) : null}

      {rx.diagnosis ? (
        <View style={styles.block}>
          <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
            Diagnosis
          </Text>
          <Text variant="bodyLarge">{rx.diagnosis}</Text>
        </View>
      ) : null}

      <View style={styles.block}>
        <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
          Medicines
        </Text>
        {rx.items.map((m, i) => (
          <Card key={m.id} mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface, opacity: cancelled ? 0.6 : 1 }}>
            <Card.Content style={styles.item}>
              <View style={styles.itemHead}>
                <Text variant="titleMedium" style={[styles.bold, styles.flex]}>
                  {`${i + 1}. ${m.medicineName}${m.strength ? ` ${m.strength}` : ''}`}
                </Text>
                {m.route ? <StatusPill tone="neutral" label={m.route} /> : null}
              </View>
              <Text variant="bodyMedium">{[m.dosage, m.frequency, m.duration].filter(Boolean).join(' · ')}</Text>
              {m.instructions ? (
                <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                  {m.instructions}
                </Text>
              ) : null}
            </Card.Content>
          </Card>
        ))}
      </View>

      {rx.notes ? (
        <View style={styles.block}>
          <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
            Doctor’s advice
          </Text>
          <Text variant="bodyMedium">{rx.notes}</Text>
        </View>
      ) : null}

      <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
        Take medicines only as your doctor wrote them. If something is unclear, ask your doctor or a pharmacist.
      </Text>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  missing: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  head: { gap: spacing.xxs },
  bold: { fontWeight: '700' },
  flex: { flex: 1 },
  banner: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, alignItems: 'flex-start' },
  block: { gap: spacing.sm },
  item: { gap: spacing.xs },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
