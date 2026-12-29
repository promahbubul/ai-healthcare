import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Avatar, Button, Dialog, Divider, List, Portal, RadioButton, Text, TextInput } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { StatusPill, type Tone } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { QueuePanel, useVideoState } from '@/components/video/queue-panel';
import { useVideoJoin } from '@/components/video/use-video-join';
import { VideoEmailDialog } from '@/components/video/video-email';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  appointmentsStore,
  awaitingPayment,
  canChange,
  CHANGE_CUTOFF_LABEL,
  CHANGE_CUTOFF_MINUTES,
  dhakaDay,
  formatDate,
  formatTime,
  paymentLine,
  relativeDay,
  visitEndsAt,
  whenLabel,
  useAppointments,
  type Appointment,
} from '@/lib/appointments-store';
import { api } from '@/lib/api/endpoints';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { useDoctor } from '@/lib/doctors-store';
import { radius, spacing } from '@/theme';

const CANCEL_REASONS = ['I feel better now', 'The time no longer works', 'I booked the wrong doctor', 'I found care elsewhere', 'Other'];
const VISIT_MIN = 30;

export default function AppointmentDetailsScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { appointments } = useAppointments();
  const appointment = appointments.find((a) => a.id === id);
  const { doctor } = useDoctor(appointment?.doctorId);
  const now = useNow();
  // real API: fetch it fresh when the screen opens (or when it is not in the list yet)
  const [fetching, setFetching] = useState(!USE_MOCK_API);
  useEffect(() => {
    if (USE_MOCK_API || !id) return;
    void appointmentsStore.refresh(id).finally(() => setFetching(false));
  }, [id]);
  // real API: the server keeps the video call's email with the call, not the appointment
  const needsEmail = !USE_MOCK_API && appointment?.type === 'video' && !appointment.videoEmail;
  useEffect(() => {
    if (!needsEmail || !id) return;
    api.videoState(id).then(
      (v) => v.email && appointmentsStore.setVideoEmail(id, v.email),
      () => undefined,
    );
  }, [needsEmail, id]);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const [snack, setSnack] = useState<string | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const call = useVideoJoin(setSnack);
  // online visits are a queue on the day: show the serial and turn Join on when the doctor calls
  const queueActive =
    appointment?.type === 'video' &&
    appointment.status === 'confirmed' &&
    dhakaDay(new Date(appointment.startsAt)) === dhakaDay(new Date(now)) &&
    phaseOf(appointment, now) !== 'completed';
  const videoState = useVideoState(id, !!queueActive);

  if (!appointment || !doctor) {
    if (fetching) {
      return (
        <SubScreen>
          <ActivityIndicator style={styles.missing} />
        </SubScreen>
      );
    }
    return (
      <SubScreen>
        <View style={styles.missing}>
          <Icon name="calendar-question" size={44} color={colors.onSurfaceVariant} />
          <Text variant="titleMedium">Appointment not found</Text>
          <Button mode="contained" onPress={() => router.dismissTo('/')}>
            Back to home
          </Button>
        </View>
      </SubScreen>
    );
  }

  const video = appointment.type === 'video';
  // online visits booked by day: startsAt is when the session begins
  // booked by session: startsAt is when the session begins, serial the place in its queue
  const serial = appointment.serial;
  const start = new Date(appointment.startsAt).getTime();
  const phase = phaseOf(appointment, now);
  const changeable = canChange(appointment, now);
  // coloured only when the doctor has sent this patient the link; grey while waiting
  const canJoin = video && !!videoState?.ready;
  const joinLabel = canJoin
    ? 'Join video call'
    : videoState?.queue
      ? `Waiting · your serial ${videoState.queue.serial}`
      : `Join opens on ${relativeDay(appointment.startsAt) === 'Today' ? 'your turn' : relativeDay(appointment.startsAt)}`;
  const status = statusView[phase];
  const unpaid = phase === 'unpaid';
  const paid = appointment.payment?.status === 'paid';
  const minutesToPay = appointment.payment?.payBy ? Math.max(1, Math.ceil((new Date(appointment.payment.payBy).getTime() - now) / 60_000)) : 0;
  const pay = () => router.push({ pathname: '/appointment/pay', params: { id: appointment.id } });

  const doCancel = () => {
    setCancelOpen(false);
    void appointmentsStore.cancel(appointment.id, cancelReason).then((err) =>
      setSnack(
        err ??
          (paid
            ? `Appointment cancelled. ৳${appointment.payment!.amount} is being refunded${appointment.payment!.method ? ` to your ${appointment.payment!.method}` : ''}.`
            : 'Appointment cancelled. The place is free for others now.'),
      ),
    );
  };

  const saveEmail = async (email: string) => {
    setEmailBusy(true);
    setEmailError(null);
    try {
      await api.setVideoEmail(appointment.id, email);
      // keep the local list in step (the demo server already updated it)
      appointmentsStore.setVideoEmail(appointment.id, email);
      setEmailOpen(false);
      setSnack('Saved. The doctor will let in this Google account.');
    } catch (e) {
      setEmailError(errorMessage(e));
    } finally {
      setEmailBusy(false);
    }
  };

  const saveNote = () => {
    appointmentsStore.updateReason(appointment.id, note);
    setNoteOpen(false);
    setSnack('Note saved for your doctor');
  };

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        phase === 'cancelled' || phase === 'completed' ? (
          <Button
            mode="contained"
            icon="calendar-plus"
            onPress={() => router.push({ pathname: '/doctor/book', params: { id: doctor.id } })}>
            Book again
          </Button>
        ) : unpaid ? (
          <Button mode="contained" icon="lock-outline" onPress={pay}>
            Pay ৳{appointment.payment!.amount} to get your serial
          </Button>
        ) : video ? (
          <Button
            mode="contained"
            icon={canJoin ? 'video' : 'account-clock-outline'}
            disabled={!canJoin || call.busy}
            loading={call.busy}
            onPress={() => void call.join(() => api.joinVideo(appointment.id))}>
            {joinLabel}
          </Button>
        ) : (
          <Button mode="contained" icon="map-marker-outline" onPress={() => setSnack(`${doctor.hospital}: maps open in the full app`)}>
            Get directions
          </Button>
        )
      }>
      {/* status */}
      <View style={[styles.statusCard, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
        <StatusPill tone={status.tone} label={status.label} icon={status.icon} />
        <Text variant="headlineSmall" style={styles.bold} accessibilityRole="header">
          {relativeDay(appointment.startsAt)}, {serial ? `serial ${serial}` : formatTime(appointment.startsAt)}
        </Text>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {unpaid
            ? `Pay within ${minutesToPay} min to keep your place. Your serial is given once paid; unpaid places are released.`
            : phase === 'upcoming'
            ? `${serial ? 'The session starts' : 'Starts'} in ${countdown(start - now)}`
            : phase === 'soon'
              ? `${serial ? 'The session starts' : 'Starts'} in ${countdown(start - now)}. Get ready.`
              : phase === 'now'
                ? serial
                  ? video
                    ? 'The doctor is seeing online patients now. Wait for your turn.'
                    : `The doctor is seeing patients now at ${doctor.hospital}. Wait for your serial to be called.`
                  : 'Happening now'
                : phase === 'completed'
                  ? 'This consultation has ended.'
                  : `Cancelled: ${appointment.cancelReason ?? 'no reason given'}`}
        </Text>
        {videoState?.queue ? <QueuePanel state={videoState} /> : null}
        {appointment.rescheduledFrom && phase !== 'cancelled' ? (
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            Moved from {formatDate(appointment.rescheduledFrom)}, {formatTime(appointment.rescheduledFrom)}
          </Text>
        ) : null}
      </View>

      {/* doctor */}
      <Pressable
        onPress={() => router.push({ pathname: '/doctor/[id]', params: { id: doctor.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${doctor.name}, ${doctor.specialty}. Open profile`}
        style={({ pressed }) => [
          styles.doctor,
          { backgroundColor: colors.surface, borderColor: colors.outlineVariant, opacity: pressed ? 0.7 : 1 },
        ]}>
        <Avatar.Text size={48} label={doctor.initials} style={{ backgroundColor: colors.primaryContainer }} color={colors.onPrimaryContainer} />
        <View style={styles.flex}>
          <Text variant="titleMedium" style={styles.bold}>
            {doctor.name}
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            {doctor.specialty} · {doctor.qualifications[0]}
          </Text>
        </View>
        <Icon name="chevron-right" size={22} color={colors.onSurfaceVariant} />
      </Pressable>

      <Group label="Details">
        <Row icon="calendar-blank-outline" title="Date" value={formatDate(appointment.startsAt)} />
        {serial || appointment.endsAt ? (
          <>
            <Row icon="clock-outline" title={video ? 'Online hours' : 'Clinic hours'} value={`${formatTime(appointment.startsAt)} – ${formatTime(new Date(visitEndsAt(appointment)).toISOString())} (Bangladesh time)`} />
            <Row
              icon="ticket-confirmation-outline"
              title="Serial"
              value={serial ? `${serial} · the doctor sees patients in serial order` : unpaid ? 'Given once you pay, in payment order' : 'None'}
            />
          </>
        ) : (
          <Row icon="clock-outline" title="Time" value={`${formatTime(appointment.startsAt)} – ${formatTime(new Date(start + VISIT_MIN * 60_000).toISOString())} (Bangladesh time)`} />
        )}
        <Row
          icon={video ? 'video-outline' : 'hospital-building'}
          title="Type"
          value={video ? 'Video consultation' : `In-person · ${doctor.hospital}`}
        />
        <Row icon="account-outline" title="Patient" value={appointment.patientName} />
        <Row icon="cash" title={appointment.payment ? 'Payment' : 'Fee'} value={paymentLine(appointment)} />
        <Row icon="pound" title="Booking ID" value={appointment.id.toUpperCase()} />
      </Group>

      <Group label="Note for your doctor">
        <List.Item
          title={appointment.reason || 'No note yet'}
          titleNumberOfLines={4}
          titleStyle={appointment.reason ? undefined : { color: colors.onSurfaceVariant }}
          description="Symptoms, questions or medicines you take. Only your doctor sees this."
          descriptionNumberOfLines={2}
          left={(p) => <List.Icon {...p} icon="note-text-outline" color={colors.primary} />}
          right={
            // with the real API the reason is set when booking; more goes in the pre-visit questions
            phase === 'cancelled' || phase === 'completed' || !USE_MOCK_API
              ? undefined
              : () => (
                  <Button
                    compact
                    onPress={() => {
                      setNote(appointment.reason);
                      setNoteOpen(true);
                    }}>
                    {appointment.reason ? 'Edit' : 'Add'}
                  </Button>
                )
          }
        />
        {phase !== 'cancelled' && phase !== 'completed' ? <Divider /> : null}
        {phase !== 'cancelled' && phase !== 'completed' ? (
          <List.Item
            title="Pre-visit questions"
            description="Answer a few questions so your doctor is ready for you"
            left={(p) => <List.Icon {...p} icon="clipboard-text-outline" color={colors.primary} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => router.push({ pathname: '/appointment/intake', params: { id: appointment.id } })}
          />
        ) : null}
        {phase !== 'cancelled' && phase !== 'completed' ? <Divider /> : null}
        {phase !== 'cancelled' && phase !== 'completed' ? (
            <List.Item
              title="Share reports"
              description="Pick reports from Records for the doctor to review"
              left={(p) => <List.Icon {...p} icon="file-document-multiple-outline" color={colors.primary} />}
              right={(p) => <List.Icon {...p} icon="chevron-right" />}
              onPress={() => router.navigate('/records')}
            />
        ) : null}
      </Group>

      {phase === 'completed' ? (
        <Group label="After your visit">
          <List.Item
            title="Visit summary"
            description="Your doctor's advice and medicines in simple words"
            left={(p) => <List.Icon {...p} icon="file-document-outline" color={colors.primary} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => router.push({ pathname: '/appointment/summary', params: { id: appointment.id } })}
          />
          <Divider />
          <List.Item
            title="Rate your visit"
            description="Help other patients choose"
            left={(p) => <List.Icon {...p} icon="star-outline" color={colors.primary} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => router.push({ pathname: '/appointment/review', params: { id: appointment.id } })}
          />
        </Group>
      ) : null}

      {video && phase !== 'cancelled' && phase !== 'completed' ? (
        <Group label="Before the video call">
          <List.Item
            title={appointment.videoEmail ?? 'No email yet'}
            titleStyle={appointment.videoEmail ? styles.bold : { color: colors.error }}
            description="Google Meet: the doctor lets in only this account. Sign in with it on your phone."
            descriptionNumberOfLines={2}
            left={(p) => <List.Icon {...p} icon="google" color={colors.primary} />}
            right={() => (
              <Button
                compact
                onPress={() => {
                  setEmailError(null);
                  setEmailOpen(true);
                }}>
                {appointment.videoEmail ? 'Change' : 'Add'}
              </Button>
            )}
          />
          <Divider />
          <View style={styles.tips}>
            <Tip icon="wifi" text="Use a stable internet connection, Wi-Fi if possible." />
            <Tip icon="volume-high" text="Sit in a quiet, well-lit place and allow camera and microphone access." />
            <Tip icon="pill" text="Keep your current medicines and recent reports close by." />
          </View>
        </Group>
      ) : null}

      {unpaid ? (
        <Button mode="outlined" icon="close-circle-outline" textColor={colors.error} style={{ borderColor: colors.error }} onPress={() => setCancelOpen(true)}>
          Cancel booking
        </Button>
      ) : phase !== 'cancelled' && phase !== 'completed' ? (
        <View style={styles.manage}>
          <View style={styles.manageRow}>
            <Button
              mode="outlined"
              icon="calendar-refresh"
              disabled={!changeable}
              style={styles.flex}
              onPress={() =>
                router.push({ pathname: '/doctor/book', params: { id: doctor.id, reschedule: appointment.id } })
              }>
              {serial ? 'Change date' : 'Reschedule'}
            </Button>
            <Button
              mode="outlined"
              icon="close-circle-outline"
              disabled={!changeable}
              textColor={colors.error}
              style={[styles.flex, changeable && { borderColor: colors.error }]}
              onPress={() => setCancelOpen(true)}>
              Cancel
            </Button>
          </View>
          <Text variant="bodySmall" style={[styles.center, { color: colors.onSurfaceVariant }]}>
            {changeable
              ? `Free to reschedule or cancel until ${formatTime(new Date(start - CHANGE_CUTOFF_MINUTES * 60_000).toISOString())}, ${relativeDay(new Date(start - CHANGE_CUTOFF_MINUTES * 60_000).toISOString()).replace(/^(Today|Tomorrow)$/, (d) => d.toLowerCase())}.`
              : `Changes close ${CHANGE_CUTOFF_LABEL} before the start. For help, contact support from Profile.`}
          </Text>
        </View>
      ) : null}

      {call.dialog}
      <VideoEmailDialog
        visible={emailOpen}
        title="Google account for the call"
        initial={appointment.videoEmail ?? appointmentsStore.lastVideoEmail()}
        confirmLabel="Save"
        busy={emailBusy}
        error={emailError}
        onDismiss={() => setEmailOpen(false)}
        onSubmit={(e) => void saveEmail(e)}
      />
      <Portal>
        <Dialog visible={cancelOpen} onDismiss={() => setCancelOpen(false)}>
          <Dialog.Icon icon="calendar-remove-outline" color={colors.error} />
          <Dialog.Title style={styles.center}>Cancel this appointment?</Dialog.Title>
          <Dialog.Content style={styles.dialogBody}>
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              {doctor.name}, {formatDate(appointment.startsAt)}, {whenLabel(appointment)}.{' '}
              {paid
                ? `The ৳${appointment.payment!.amount} you paid is refunded in full${appointment.payment!.method ? ` to your ${appointment.payment!.method}` : ''}.`
                : 'Nothing is charged.'}
            </Text>
            <Text variant="labelLarge">Why are you cancelling?</Text>
            <RadioButton.Group value={cancelReason} onValueChange={setCancelReason}>
              {CANCEL_REASONS.map((r) => (
                <RadioButton.Item key={r} label={r} value={r} style={styles.radio} labelVariant="bodyMedium" />
              ))}
            </RadioButton.Group>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setCancelOpen(false)}>Keep it</Button>
            <Button textColor={colors.error} onPress={doCancel}>
              Cancel appointment
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={noteOpen} onDismiss={() => setNoteOpen(false)}>
          <Dialog.Title>Note for your doctor</Dialog.Title>
          <Dialog.Content>
            <TextInput
              mode="outlined"
              value={note}
              onChangeText={(t) => setNote(t.slice(0, 300))}
              placeholder="e.g. Headache for 3 days, BP 140/90 this morning"
              multiline
              numberOfLines={4}
              autoFocus
            />
            <Text variant="bodySmall" style={[styles.counter, { color: colors.onSurfaceVariant }]}>
              {note.length}/300
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setNoteOpen(false)}>Cancel</Button>
            <Button onPress={saveNote}>Save</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

type Phase = 'unpaid' | 'upcoming' | 'soon' | 'now' | 'completed' | 'cancelled';

function phaseOf(a: Appointment, now: number): Phase {
  if (a.status === 'cancelled') return 'cancelled';
  if (a.status === 'pending_payment') return awaitingPayment(a, now) ? 'unpaid' : 'cancelled';
  const start = new Date(a.startsAt).getTime();
  if (a.status === 'completed' || now >= visitEndsAt(a)) return 'completed';
  if (now >= start) return 'now';
  if (start - now <= 60 * 60_000) return 'soon';
  return 'upcoming';
}

const statusView: Record<Phase, { tone: Tone; label: string; icon: IconName }> = {
  unpaid: { tone: 'warning', label: 'Waiting for payment', icon: 'timer-sand' },
  upcoming: { tone: 'good', label: 'Confirmed', icon: 'check-circle' },
  soon: { tone: 'warning', label: 'Starting soon', icon: 'clock-alert-outline' },
  now: { tone: 'good', label: 'In progress', icon: 'record-circle-outline' },
  completed: { tone: 'neutral', label: 'Completed', icon: 'check-all' },
  cancelled: { tone: 'critical', label: 'Cancelled', icon: 'close-circle' },
};

/** "2 days 3 h", "3 h 20 min" or "12 min" */
function countdown(ms: number) {
  const min = Math.max(1, Math.round(ms / 60_000));
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d) return `${d} ${d === 1 ? 'day' : 'days'}${h ? ` ${h} h` : ''}`;
  if (h) return `${h} h${m ? ` ${m} min` : ''}`;
  return `${m} min`;
}

/** re-render every 30 s for the countdown and the Join button */
function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Row({ icon, title, value }: { icon: IconName; title: string; value: string }) {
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

function Tip({ icon, text }: { icon: IconName; text: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.tip}>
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
  missing: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  statusCard: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  doctor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  tips: { padding: spacing.lg, gap: spacing.md },
  tip: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  manage: { gap: spacing.sm },
  manageRow: { flexDirection: 'row', gap: spacing.sm },
  dialogBody: { gap: spacing.sm },
  radio: { paddingHorizontal: 0, paddingVertical: 2 },
  counter: { textAlign: 'right', marginTop: spacing.xs },
});
