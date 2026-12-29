import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Avatar, Button, Divider, List, Text } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { formatDate, formatTime, paymentLine, useAppointments, visitEndsAt } from '@/lib/appointments-store';
import { doctors } from '@/lib/mock-data';
import { spacing } from '@/theme';

export default function BookingConfirmedScreen() {
  const { colors } = useAppTheme();
  const { appointmentId } = useLocalSearchParams<{ appointmentId: string }>();
  const { appointments } = useAppointments();
  const appointment = appointments.find((a) => a.id === appointmentId);
  const doctor = doctors.find((d) => d.id === appointment?.doctorId);

  const home = () => router.dismissTo('/');

  if (!appointment || !doctor) {
    return (
      <SubScreen>
        <View style={styles.hero}>
          <Icon name="calendar-question" size={44} color={colors.onSurfaceVariant} />
          <Text variant="titleMedium">Booking not found</Text>
          <Button mode="contained" onPress={home}>
            Back to home
          </Button>
        </View>
      </SubScreen>
    );
  }

  const video = appointment.type === 'video';
  const serial = appointment.serial;
  const hours = `${formatTime(appointment.startsAt)} – ${formatTime(new Date(visitEndsAt(appointment)).toISOString())}`;

  return (
    <SubScreen
      footer={
        <View style={styles.actions}>
          <Button mode="contained" onPress={home}>
            Back to home
          </Button>
          <Button mode="text" onPress={() => router.replace({ pathname: '/appointment/[id]', params: { id: appointment.id } })}>
            View appointment
          </Button>
        </View>
      }>
      <View style={styles.hero} accessibilityLiveRegion="polite">
        <View style={[styles.check, { backgroundColor: colors.goodContainer }]}>
          <Icon name="check-circle" size={56} color={colors.good} />
        </View>
        <Text variant="headlineSmall" style={[styles.bold, styles.center]} accessibilityRole="header">
          {serial ? 'Serial booked' : 'Appointment booked'}
        </Text>
        {serial ? (
          <View style={[styles.serial, { backgroundColor: colors.primaryContainer }]} accessibilityLabel={`Your serial is ${serial}`}>
            <Text variant="labelLarge" style={{ color: colors.onPrimaryContainer }}>
              Your serial
            </Text>
            <Text variant="displaySmall" style={[styles.bold, { color: colors.onPrimaryContainer }]}>
              {serial}
            </Text>
          </View>
        ) : null}
        <Text variant="bodyMedium" style={[styles.center, { color: colors.onSurfaceVariant }]}>
          {serial
            ? `${doctor.name} sees ${video ? 'online' : 'clinic'} patients on ${formatDate(appointment.startsAt)}, ${hours}. Be ready from ${formatTime(appointment.startsAt)}; you will be called in serial order.`
            : `${doctor.name} will see ${appointment.patientName.split(' ')[0]} on ${formatDate(appointment.startsAt)} at ${formatTime(appointment.startsAt)}.`}
        </Text>
        <View style={styles.pillWrap}>
          <StatusPill tone="good" label="Confirmed" />
        </View>
      </View>

      <Group label="Appointment details">
        <List.Item
          title={doctor.name}
          description={doctor.specialty}
          left={() => (
            <Avatar.Text
              size={40}
              label={doctor.initials}
              style={[styles.avatar, { backgroundColor: colors.primaryContainer }]}
              color={colors.onPrimaryContainer}
            />
          )}
        />
        <Divider />
        <Row icon="calendar-blank-outline" title="Date" value={formatDate(appointment.startsAt)} />
        {serial ? (
          <>
            <Row icon="clock-outline" title={video ? 'Online hours' : 'Clinic hours'} value={`${hours} (Bangladesh time)`} />
            <Row icon="ticket-confirmation-outline" title="Serial" value={String(serial)} />
          </>
        ) : (
          <Row icon="clock-outline" title="Time" value={`${formatTime(appointment.startsAt)} (Bangladesh time)`} />
        )}
        <Row
          icon={video ? 'video-outline' : 'hospital-building'}
          title="Type"
          value={video ? 'Video consultation' : `In-person · ${doctor.hospital}`}
        />
        <Row icon="account-outline" title="Patient" value={appointment.patientName} />
        {appointment.reason ? <Row icon="text-box-outline" title="Reason" value={appointment.reason} /> : null}
        <Row icon="cash" title={appointment.payment ? 'Payment' : 'Fee'} value={paymentLine(appointment)} />
        <Row icon="pound" title="Booking ID" value={appointment.id.toUpperCase()} />
      </Group>

      <Group label="What happens next">
        <View style={styles.next}>
          <NextStep icon="bell-ring-outline" text="We will remind you 1 day and 30 minutes before." />
          {video ? (
            <>
              <NextStep icon="account-clock-outline" text="On the day, Home shows your serial and which serial the doctor is seeing now." />
              <NextStep icon="video-outline" text="When it is your turn the doctor sends the Meet link: you get a notification and the Join button turns on." />
              <NextStep icon="google" text={`The call is on Google Meet. Sign in with ${appointment.videoEmail ?? 'the email you gave'}: the doctor lets in only that account.`} />
            </>
          ) : (
            <NextStep
              icon="map-marker-outline"
              text={serial ? `Be at ${doctor.hospital} from ${formatTime(appointment.startsAt)}. Patients are called in serial order.` : `Arrive 15 minutes early at ${doctor.hospital}.`}
            />
          )}
          <NextStep icon="file-document-outline" text="Keep recent reports ready. You can share them from Records." />
          <NextStep
            icon="calendar-refresh"
            text={`${serial ? 'Free change of date or cancel up to 60 minutes before the session starts.' : 'Free reschedule or cancel up to 60 minutes before.'}${appointment.payment?.status === 'paid' ? ' If you cancel in time, the payment is refunded in full.' : ''}`}
          />
        </View>
      </Group>
    </SubScreen>
  );
}

function Row({ icon, title, value }: { icon: React.ComponentProps<typeof Icon>['name']; title: string; value: string }) {
  const { colors } = useAppTheme();
  return (
    <List.Item
      title={title}
      description={value}
      descriptionNumberOfLines={3}
      titleStyle={{ color: colors.onSurfaceVariant, fontSize: 13 }}
      descriptionStyle={{ color: colors.onSurface, fontSize: 15 }}
      left={(p) => <List.Icon {...p} icon={icon} color={colors.primary} />}
    />
  );
}

function NextStep({ icon, text }: { icon: React.ComponentProps<typeof Icon>['name']; text: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.nextRow}>
      <Icon name={icon} size={18} color={colors.primary} />
      <Text variant="bodyMedium" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  center: { textAlign: 'center' },
  hero: { alignItems: 'center', gap: spacing.md, paddingTop: spacing.md },
  check: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  avatar: { marginLeft: spacing.lg },
  next: { padding: spacing.lg, gap: spacing.md },
  nextRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  actions: { gap: spacing.xs },
  pillWrap: { alignItems: 'center' },
  serial: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, borderRadius: 16 },
});
