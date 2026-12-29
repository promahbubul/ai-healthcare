import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Avatar, Button, Text } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { QueuePanel, useVideoState } from '@/components/video/queue-panel';
import { useVideoJoin } from '@/components/video/use-video-join';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/lib/api/endpoints';
import { dhakaDay, relativeDay, whenLabel, type Appointment } from '@/lib/appointments-store';
import { patient } from '@/lib/mock-data';
import { USE_MOCK_API } from '@/lib/api/client';
import { useKnownDoctor } from '@/lib/doctors-store';
import { radius, spacing } from '@/theme';

/** Highlighted "next appointment" card on the patient home. */
export function AppointmentCard({ appointment }: { appointment: Appointment }) {
  const { colors } = useAppTheme();
  const doctor = useKnownDoctor(appointment.doctorId);
  const now = useNow();
  const [joinError, setJoinError] = useState<string | null>(null);
  const call = useVideoJoin(setJoinError);
  const today = dhakaDay(new Date(appointment.startsAt)) === dhakaDay(new Date(now));
  const videoState = useVideoState(appointment.id, appointment.type === 'video' && appointment.status === 'confirmed' && today);
  if (!doctor) return null;

  const video = appointment.type === 'video';
  const unpaid = appointment.status === 'pending_payment';
  // coloured only when the doctor has sent this patient the link (their turn)
  const canJoin = video && !!videoState?.ready;
  const waitLabel = videoState?.queue ? `Serial ${videoState.queue.serial} · waiting` : today ? 'Join on your turn' : `Join on ${relativeDay(appointment.startsAt)}`;
  // real API: a booking for a family member carries its id; the demo compares names
  const forSomeoneElse = USE_MOCK_API ? appointment.patientName !== patient.fullName : !!appointment.familyMemberId;
  const subtitle = [doctor.specialty, forSomeoneElse ? `for ${appointment.patientName.split(' ')[0]}` : appointment.reason]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={[styles.card, { backgroundColor: colors.primary }]}>
      <View style={styles.top}>
        <Avatar.Text size={44} label={doctor.initials} style={{ backgroundColor: colors.onPrimary }} color={colors.primary} />
        <View style={styles.flex}>
          <Text variant="titleMedium" style={[styles.bold, { color: colors.onPrimary }]}>
            {doctor.name}
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onPrimary, opacity: 0.85 }} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>

      <View style={[styles.when, { backgroundColor: 'rgba(255,255,255,0.16)' }]}>
        <Row icon="calendar-blank-outline" text={relativeDay(appointment.startsAt)} color={colors.onPrimary} />
        <Row icon="clock-outline" text={whenLabel(appointment)} color={colors.onPrimary} />
        <Row icon={video ? 'video-outline' : 'hospital-building'} text={video ? 'Video' : 'Clinic'} color={colors.onPrimary} />
      </View>

      {videoState?.queue ? <QueuePanel state={videoState} tone="onPrimary" /> : null}

      <View style={styles.actions}>
        {unpaid ? (
          <Button
            mode="contained"
            buttonColor={colors.onPrimary}
            textColor={colors.primary}
            icon="lock-outline"
            style={styles.flex}
            onPress={() => router.push({ pathname: '/appointment/pay', params: { id: appointment.id } })}>
            Pay ৳{appointment.payment?.amount ?? appointment.fee}
          </Button>
        ) : canJoin ? (
          <Button
            mode="contained"
            buttonColor={colors.onPrimary}
            textColor={colors.primary}
            icon="video"
            style={styles.flex}
            loading={call.busy}
            disabled={call.busy}
            onPress={() => {
              setJoinError(null);
              void call.join(() => api.joinVideo(appointment.id));
            }}>
            Join call
          </Button>
        ) : video ? (
          <View style={[styles.locked, { backgroundColor: 'rgba(255,255,255,0.16)' }]} accessible accessibilityLabel={`${waitLabel}. Join turns on when the doctor calls you.`}>
            <Icon name="account-clock-outline" size={16} color={colors.onPrimary} />
            <Text variant="labelLarge" style={{ color: colors.onPrimary }}>
              {waitLabel}
            </Text>
          </View>
        ) : null}
        <Button
          mode="outlined"
          textColor={colors.onPrimary}
          style={[styles.flex, { borderColor: colors.onPrimary }]}
          onPress={() => router.push({ pathname: '/appointment/[id]', params: { id: appointment.id } })}>
          Details
        </Button>
      </View>
      {joinError ? (
        <Text variant="bodySmall" style={[styles.caption, { color: colors.onPrimary }]} accessibilityLiveRegion="polite">
          {joinError}
        </Text>
      ) : null}
      {unpaid ? (
        <Text variant="labelSmall" style={[styles.caption, { color: colors.onPrimary }]} numberOfLines={2}>
          Not paid yet: pay soon to keep your place and get your serial
        </Text>
      ) : video && appointment.videoEmail ? (
        <Text variant="labelSmall" style={[styles.caption, { color: colors.onPrimary }]} numberOfLines={1}>
          Google Meet · join as {appointment.videoEmail}
        </Text>
      ) : null}
      {call.dialog}
      {!video ? (
        <Text variant="labelSmall" style={[styles.caption, { color: colors.onPrimary }]} numberOfLines={1}>
          {doctor.hospital} · arrive 15 minutes early
        </Text>
      ) : null}
    </View>
  );
}

/** Small row for the other upcoming appointments under the main card. */
export function UpcomingRow({ appointment }: { appointment: Appointment }) {
  const { colors } = useAppTheme();
  const doctor = useKnownDoctor(appointment.doctorId);
  if (!doctor) return null;
  const video = appointment.type === 'video';

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/appointment/[id]', params: { id: appointment.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${doctor.name}, ${relativeDay(appointment.startsAt)}, ${whenLabel(appointment)}. Open details`}
      style={({ pressed }) => [
        styles.row2,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant, opacity: pressed ? 0.7 : 1 },
      ]}>
      <View style={[styles.dateBox, { backgroundColor: colors.primaryContainer }]}>
        <Icon name={video ? 'video-outline' : 'hospital-building'} size={18} color={colors.onPrimaryContainer} />
      </View>
      <View style={styles.flex}>
        <Text variant="titleSmall" style={styles.bold} numberOfLines={1}>
          {doctor.name}
        </Text>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }} numberOfLines={1}>
          {relativeDay(appointment.startsAt)} · {whenLabel(appointment)}
          {(USE_MOCK_API ? appointment.patientName !== patient.fullName : !!appointment.familyMemberId)
            ? ` · for ${appointment.patientName.split(' ')[0]}`
            : ''}
        </Text>
      </View>
      <Text variant="labelMedium" style={{ color: appointment.status === 'pending_payment' ? colors.error : colors.primary }}>
        {appointment.status === 'pending_payment' ? 'Pay now' : video ? 'Video' : 'Clinic'}
      </Text>
      <Icon name="chevron-right" size={20} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

/** Empty state when nothing is booked. */
export function NoAppointmentCard() {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.empty, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
      <Icon name="calendar-blank-outline" size={32} color={colors.primary} />
      <View style={styles.flex}>
        <Text variant="titleSmall" style={styles.bold}>
          No upcoming appointments
        </Text>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          Book a verified doctor for a video call or a clinic visit.
        </Text>
      </View>
      <Button mode="contained" compact onPress={() => router.navigate('/doctors')}>
        Book
      </Button>
    </View>
  );
}

/** re-render every 30 s so the Join button opens on time */
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Row({ icon, text, color }: { icon: IconName; text: string; color: string }) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={16} color={color} />
      <Text variant="labelLarge" style={{ color }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  locked: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.pill,
    minHeight: 40,
  },
  when: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm },
  caption: { opacity: 0.85, textAlign: 'center', marginTop: -spacing.xs },
  row2: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  dateBox: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  empty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
});
