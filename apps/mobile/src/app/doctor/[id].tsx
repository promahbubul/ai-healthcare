import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Avatar, Button, Chip, Dialog, Divider, List, Portal, Text } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { feeFor, formatDate, formatTime, nextOpenSessions, useAppointments, weeklySessions } from '@/lib/appointments-store';
import { useDoctor, useDoctorSessions } from '@/lib/doctors-store';
import { radius, spacing } from '@/theme';

export default function DoctorProfileScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { doctor, loading, error } = useDoctor(id);
  const [verifiedOpen, setVerifiedOpen] = useState(false);
  // re-read after a booking so a session that just filled up drops out
  const { appointments } = useAppointments();
  const sessionsState = useDoctorSessions(id, appointments.length);

  const nextSessions = useMemo(
    () => (doctor ? nextOpenSessions(doctor.id, 3).filter((s) => !s.mine) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [doctor, appointments, sessionsState.version],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const weekly = useMemo(() => (doctor ? weeklySessions(doctor.id) : []), [doctor, sessionsState.version]);

  if (!doctor && loading) {
    return (
      <SubScreen>
        <ActivityIndicator style={styles.missing} />
      </SubScreen>
    );
  }

  if (!doctor) {
    return (
      <SubScreen>
        <View style={styles.missing}>
          <Icon name="account-question-outline" size={44} color={colors.onSurfaceVariant} />
          <Text variant="titleMedium">{error ?? 'Doctor not found'}</Text>
          <Button mode="contained" onPress={() => router.back()}>
            Go back
          </Button>
        </View>
      </SubScreen>
    );
  }

  const book = (at?: { session: string; day: string }) =>
    router.push({ pathname: '/doctor/book', params: { id: doctor.id, ...at } });

  return (
    <SubScreen
      footer={
        <View style={styles.footer}>
          <View>
            <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
              Consultation fee
            </Text>
            <Text variant="titleMedium" style={styles.bold}>
              {doctor.video && doctor.videoFee ? `৳${doctor.videoFee} – ৳${doctor.fee}` : `৳${doctor.fee}`}
            </Text>
          </View>
          <Button mode="contained" icon="calendar-plus" onPress={() => book()} style={styles.flex}>
            Book appointment
          </Button>
        </View>
      }>
      <Stack.Screen options={{ title: doctor.name }} />

      {/* header */}
      <View style={styles.hero}>
        <Avatar.Text
          size={84}
          label={doctor.initials}
          style={{ backgroundColor: colors.primaryContainer }}
          color={colors.onPrimaryContainer}
        />
        <View style={styles.heroText}>
          <Text variant="headlineSmall" style={styles.bold} accessibilityRole="header">
            {doctor.name}
          </Text>
          <Text variant="titleSmall" style={{ color: colors.primary }}>
            {doctor.specialty}
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant, textAlign: 'center' }}>
            {doctor.qualifications.join(' · ')}
          </Text>
        </View>
        <Pressable
          onPress={() => setVerifiedOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Verified doctor. What does this mean?"
          hitSlop={8}>
          <StatusPill tone="good" icon="check-decagram" label={`BMDC verified · ${doctor.bmdc}`} />
        </Pressable>
      </View>

      {/* stats */}
      <View style={[styles.stats, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
        <Stat
          icon="star"
          value={doctor.reviews ? String(doctor.rating) : 'New'}
          label={doctor.reviews ? `${doctor.reviews} reviews` : 'No reviews yet'}
        />
        <View style={[styles.statDivider, { backgroundColor: colors.outlineVariant }]} />
        <Stat icon="briefcase-outline" value={`${doctor.experienceYears} yrs`} label="Experience" />
        <View style={[styles.statDivider, { backgroundColor: colors.outlineVariant }]} />
        <Stat
          icon={doctor.video ? 'video-outline' : 'hospital-building'}
          value={doctor.video ? 'Yes' : 'No'}
          label="Video calls"
        />
      </View>

      {doctor.about ? (
        <Section title="About">
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {doctor.about}
          </Text>
        </Section>
      ) : null}

      <Section title="Next sessions">
        {sessionsState.loading ? (
          <ActivityIndicator />
        ) : nextSessions.length ? (
          <View style={styles.wrap}>
            {nextSessions.map((s) => (
              <Chip
                key={`${s.id}@${s.day}`}
                icon={s.type === 'video' ? 'video-outline' : 'hospital-building'}
                mode="outlined"
                onPress={() => book({ session: s.id, day: s.day })}
                style={{ backgroundColor: colors.surface }}
                accessibilityLabel={`Take a serial: ${s.type === 'video' ? 'online' : 'clinic'}, ${formatDate(s.startsAt)} from ${formatTime(s.startsAt)}, ${s.left} places left`}>
                {`${formatDate(s.startsAt).replace(/ \d{4}$/, '')} · ${formatTime(s.startsAt)} · ${s.left} left`}
              </Chip>
            ))}
          </View>
        ) : (
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {sessionsState.error ?? 'No places left this week.'}
          </Text>
        )}
      </Section>

      <Group label="Weekly schedule · book a date and get a serial">
        {weekly.map((w, i) => (
          <View key={i}>
            {i ? <Divider /> : null}
            <List.Item
              title={w.type === 'video' ? 'Online · video call' : `Clinic · ${doctor.hospital}`}
              titleNumberOfLines={2}
              description={`${w.days}\n${w.hours} · up to ${w.max} patients`}
              descriptionNumberOfLines={3}
              left={(p) => <List.Icon {...p} icon={w.type === 'video' ? 'video-outline' : 'hospital-building'} color={colors.primary} />}
              right={() => <Fee amount={feeFor(doctor, w.type)} />}
            />
          </View>
        ))}
      </Group>

      {doctor.services.length ? (
        <Section title="Services">
          <View style={styles.wrap}>
            {doctor.services.map((s) => (
              <Chip key={s} compact style={{ backgroundColor: colors.secondaryContainer }} textStyle={{ color: colors.onSecondaryContainer }}>
                {s}
              </Chip>
            ))}
          </View>
        </Section>
      ) : null}

      <Group label="Details">
        <List.Item
          title="Languages"
          description={doctor.languages.join(', ') || 'Bangla'}
          left={(p) => <List.Icon {...p} icon="translate" color={colors.primary} />}
        />
        <Divider />
        <List.Item
          title="Chamber"
          description={doctor.hospital}
          left={(p) => <List.Icon {...p} icon="map-marker-outline" color={colors.primary} />}
        />
      </Group>

      <Text variant="bodySmall" style={[styles.note, { color: colors.onSurfaceVariant }]}>
        Reviews come only from patients who completed a consultation with this doctor.
      </Text>

      <Portal>
        <Dialog visible={verifiedOpen} onDismiss={() => setVerifiedOpen(false)}>
          <Dialog.Icon icon="check-decagram" color={colors.good} />
          <Dialog.Title style={styles.center}>Verified doctor</Dialog.Title>
          <Dialog.Content style={styles.dialogBody}>
            <Text variant="bodyMedium">
              We checked this doctor&apos;s registration ({doctor.bmdc}) with the Bangladesh Medical & Dental Council
              (BMDC), plus their degree certificates and chamber details.
            </Text>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              Verification is renewed every year. It confirms identity and licence, not the outcome of any treatment.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setVerifiedOpen(false)}>Got it</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="titleMedium" style={styles.bold} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Stat({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.stat}>
      <View style={styles.statValue}>
        <Icon name={icon} size={16} color={icon === 'star' ? colors.warning : colors.primary} />
        <Text variant="titleMedium" style={styles.bold}>
          {value}
        </Text>
      </View>
      <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
        {label}
      </Text>
    </View>
  );
}

function Fee({ amount }: { amount: number }) {
  return (
    <Text variant="titleSmall" style={[styles.bold, styles.fee]}>
      ৳{amount}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  center: { textAlign: 'center' },
  missing: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  hero: { alignItems: 'center', gap: spacing.md },
  heroText: { alignItems: 'center', gap: spacing.xxs },
  stats: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
  },
  stat: { flex: 1, alignItems: 'center', gap: spacing.xxs },
  statValue: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statDivider: { width: StyleSheet.hairlineWidth, marginVertical: spacing.xs },
  section: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fee: { alignSelf: 'center' },
  note: { marginTop: -spacing.sm },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  dialogBody: { gap: spacing.md },
});
