import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Dialog, Divider, HelperText, Portal, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { EmptyState, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { errorMessage } from '@/lib/api/client';
import { practiceApi } from '@/lib/api/practice';
import type { DoctorAppointment } from '@/lib/api/practice-types';
import { dhakaDay, formatDate, formatTime } from '@/lib/appointments-store';
import { APPT_STATUS, inSession, patientLine, todayInDhaka, useOnFocus } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { NEW_MEET_URL, openUrl, parseMeetLink } from '@/lib/video';
import { radius, spacing } from '@/theme';

const WAITING = ['CONFIRMED', 'CHECKED_IN'];

/**
 * One session's patients in serial order. The doctor calls them one by one: for an online
 * session, "Call" sends the session's Meet link to that patient (their Join button turns on)
 * and starts the consultation; "Complete" finishes it, then the next serial is called.
 */
export default function SessionScreen() {
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ startsAt: string; type: string }>();
  const startsAt = params.startsAt ?? '';
  const type = params.type === 'ONLINE' ? 'ONLINE' : 'IN_PERSON';
  const online = type === 'ONLINE';
  const day = startsAt ? dhakaDay(new Date(startsAt)) : todayInDhaka();

  const list = useRequest(practiceApi.appointments);
  const schedule = useRequest(practiceApi.availability);
  const video = useRequest(practiceApi.videoState);
  const { run } = list;
  const { run: runSchedule } = schedule;
  const load = useCallback(() => {
    void runSchedule();
    return run({ date: day });
  }, [run, runSchedule, day]);
  useOnFocus(load);

  const rows = (list.data?.items ?? [])
    .filter((a) => inSession(a, startsAt, type) && a.status !== 'CANCELLED')
    .sort((x, y) => (x.serial ?? 999) - (y.serial ?? 999));
  const current = rows.find((a) => a.status === 'IN_PROGRESS') ?? null;
  const next = rows.find((a) => WAITING.includes(a.status)) ?? null;
  const seen = rows.filter((a) => a.status === 'COMPLETED').length;
  const waiting = rows.filter((a) => WAITING.includes(a.status)).length;
  const endsAt = rows[0]?.endsAt ?? null;
  const startHM = startsAt ? new Date(Date.parse(startsAt) + 6 * 3600_000).toISOString().slice(11, 16) : '';
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  const max = schedule.data?.rules.find((r) => r.weekday === weekday && r.startTime === startHM && (r.type ?? 'IN_PERSON') === type)?.maxPatients ?? null;

  // the meeting for this session: the link last sent, or one the doctor pastes now
  const focusId = (current ?? next ?? rows.find((a) => a.status !== 'NO_SHOW'))?.id ?? null;
  const { run: runVideo } = video;
  useEffect(() => {
    if (online && focusId) void runVideo(focusId);
  }, [online, focusId, runVideo, list.data]);
  const [meetLink, setMeetLink] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [tried, setTried] = useState(false);
  const [editing, setEditing] = useState(false);
  const sessionLink = meetLink ?? video.data?.lastLink ?? null;
  const draftError = parseMeetLink(draft) ? null : 'Paste the Meet link, like meet.google.com/abc-defg-hij';

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [finishing, setFinishing] = useState<DoctorAppointment | null>(null);

  const saveLink = () => {
    setTried(true);
    const url = parseMeetLink(draft);
    if (!url) return;
    setMeetLink(url);
    setDraft('');
    setTried(false);
    setEditing(false);
  };

  /** call a patient in: online, send them the session's link; then start their consultation */
  const call = async (a: DoctorAppointment) => {
    setError(null);
    if (online && !sessionLink) {
      setError('Add the Meet link for this session first (step 1 above).');
      return;
    }
    setBusy(a.id);
    try {
      if (online) await practiceApi.setVideoLink(a.id, sessionLink!);
      if (a.allowedActions.includes('start')) await practiceApi.start(a.id);
      setSnack(online ? `Link sent to serial ${a.serial}. ${a.patient.fullName} can join now.` : `Serial ${a.serial}, ${a.patient.fullName}, called in.`);
      await load();
    } catch (e) {
      setError(errorMessage(e));
      void load();
    } finally {
      setBusy(null);
    }
  };

  const complete = async (a: DoctorAppointment) => {
    setFinishing(null);
    setError(null);
    setBusy(a.id);
    try {
      await practiceApi.complete(a.id);
      const after = rows.find((x) => x.id !== a.id && WAITING.includes(x.status));
      setSnack(after ? `Done. Next is serial ${after.serial}, ${after.patient.fullName}.` : 'Done. Everyone in this session has been seen.');
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (list.loading && !list.data) {
    return (
      <SubScreen>
        <LoadingState label="Loading patients…" />
      </SubScreen>
    );
  }
  if (list.error && !list.data) {
    return (
      <SubScreen>
        <ErrorNotice message={list.error} onRetry={() => void load()} />
      </SubScreen>
    );
  }

  return (
    <SubScreen snackbar={snack} onDismissSnackbar={() => setSnack(null)}>
      {/* the session */}
      <Card mode="contained" style={{ backgroundColor: colors.primaryContainer }}>
        <Card.Content style={styles.gap}>
          <View style={styles.row}>
            <Icon name={online ? 'video-outline' : 'hospital-building'} size={22} color={colors.onPrimaryContainer} />
            <Text variant="titleMedium" style={[styles.bold, { color: colors.onPrimaryContainer }]}>
              {online ? 'Online' : 'Clinic'} · {startsAt ? formatTime(startsAt) : ''}
              {endsAt ? ` – ${formatTime(endsAt)}` : ''}
            </Text>
          </View>
          <Text variant="bodyMedium" style={{ color: colors.onPrimaryContainer }}>
            {day === todayInDhaka() ? 'Today' : formatDate(startsAt)} · {rows.length} {rows.length === 1 ? 'patient' : 'patients'} booked
            {max ? ` of ${max}` : ''}
          </Text>
          <View style={styles.counts}>
            <Count label="Seen" value={seen} />
            <Count label="Waiting" value={waiting} />
            <Count label="Now" value={current ? `#${current.serial ?? '–'}` : '–'} />
          </View>
        </Card.Content>
      </Card>

      {/* the meeting link, made once and sent to each patient in turn */}
      {online && (waiting > 0 || current) ? (
        <Card mode="outlined" style={{ borderColor: sessionLink ? colors.primary : colors.outlineVariant, backgroundColor: colors.surface }}>
          <Card.Content style={styles.gap}>
            <Text variant="titleSmall" style={styles.bold}>
              Meeting link for this session
            </Text>
            {sessionLink && !editing ? (
              <>
                <View style={styles.rowBetween}>
                  <Icon name="link-variant" size={18} color={colors.primary} />
                  <Text variant="bodyMedium" style={styles.flex} numberOfLines={1}>
                    {sessionLink.replace('https://', '')}
                  </Text>
                  <Button compact onPress={() => setEditing(true)}>
                    Change
                  </Button>
                </View>
                <Button mode="outlined" icon="video" onPress={() => void openUrl(sessionLink).catch(() => setSnack('Could not open Google Meet.'))}>
                  Open the meeting
                </Button>
                <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                  &quot;Call&quot; sends this link to that patient only. The others stay grey until their turn.
                </Text>
              </>
            ) : (
              <>
                <Button mode="outlined" icon="video-plus-outline" onPress={() => void openUrl(NEW_MEET_URL).catch(() => setSnack('Could not open Google Meet.'))}>
                  1. Make a Meet link
                </Button>
                <TextInput
                  mode="outlined"
                  label="2. Paste the Meet link"
                  placeholder="meet.google.com/abc-defg-hij"
                  value={draft}
                  onChangeText={setDraft}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  error={tried && !!draftError}
                  left={<TextInput.Icon icon="link-variant" />}
                />
                {tried && draftError ? <HelperText type="error">{draftError}</HelperText> : null}
                <View style={styles.actions}>
                  {editing ? <Button onPress={() => setEditing(false)}>Keep current</Button> : null}
                  <Button mode="contained" icon="check" onPress={saveLink}>
                    Use this link
                  </Button>
                </View>
              </>
            )}
          </Card.Content>
        </Card>
      ) : null}

      {current && waiting ? (
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          Complete serial {current.serial} before calling the next patient.
        </Text>
      ) : null}
      {error ? <ErrorNotice message={error} /> : null}

      {/* patients by serial */}
      {rows.length ? (
        <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
          {rows.map((a, i) => (
            <View key={a.id}>
              {i ? <Divider /> : null}
              <PatientRow
                appointment={a}
                isNext={!current && a.id === next?.id}
                blocked={!!current}
                busy={busy === a.id}
                disabled={!!busy}
                online={online}
                email={a.id === focusId ? (video.data?.patientEmail ?? null) : null}
                onCall={() => void call(a)}
                onComplete={() => setFinishing(a)}
              />
            </View>
          ))}
        </Card>
      ) : (
        <EmptyState icon="account-multiple-outline" title="No bookings in this session" body="Patients who book this session show up here by serial." />
      )}

      <Portal>
        <Dialog visible={!!finishing} onDismiss={() => setFinishing(null)}>
          <Dialog.Title>Finish this patient?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              Serial {finishing?.serial} · {finishing?.patient.fullName}. To add notes or a prescription first, open the consultation.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setFinishing(null)}>Not yet</Button>
            <Button onPress={() => finishing && router.push(`/practice/appointment/${finishing.id}` as Href)}>Open</Button>
            <Button mode="contained" onPress={() => finishing && void complete(finishing)}>
              Complete
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

function Count({ label, value }: { label: string; value: number | string }) {
  const { colors } = useAppTheme();
  return (
    <View style={[styles.count, { backgroundColor: colors.surface }]}>
      <Text variant="titleMedium" style={styles.bold}>
        {value}
      </Text>
      <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
        {label}
      </Text>
    </View>
  );
}

function PatientRow({
  appointment: a,
  isNext,
  blocked,
  busy,
  disabled,
  online,
  email,
  onCall,
  onComplete,
}: {
  appointment: DoctorAppointment;
  isNext: boolean;
  blocked: boolean;
  busy: boolean;
  disabled: boolean;
  online: boolean;
  email: string | null;
  onCall: () => void;
  onComplete: () => void;
}) {
  const { colors } = useAppTheme();
  const status = APPT_STATUS[a.status];
  const now = a.status === 'IN_PROGRESS';
  const waiting = WAITING.includes(a.status);
  const done = a.status === 'COMPLETED' || a.status === 'NO_SHOW';
  const open = () => router.push(`/practice/appointment/${a.id}` as Href);
  return (
    <View style={[styles.patient, now && { backgroundColor: colors.primaryContainer }, done && styles.dim]}>
      <View style={styles.rowTop}>
        <View style={[styles.serial, { backgroundColor: now ? colors.primary : colors.surfaceVariant }]}>
          <Text variant="titleMedium" style={[styles.bold, { color: now ? colors.onPrimary : colors.onSurface }]}>
            {a.serial ?? '–'}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text variant="titleSmall" style={styles.bold}>
            {a.patient.fullName}
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }} numberOfLines={2}>
            {[patientLine(a.patient), a.reason ? `“${a.reason}”` : null].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {now || done ? <StatusPill tone={status.tone} label={status.label} icon={status.icon} /> : isNext ? <StatusPill tone="neutral" label="Next" icon="arrow-right" /> : null}
      </View>

      {now && online && email ? (
        <View style={[styles.note, { backgroundColor: colors.surface }]}>
          <Icon name="account-check-outline" size={16} color={colors.onSurfaceVariant} />
          <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
            Let in only <Text style={styles.bold}>{email}</Text>
          </Text>
        </View>
      ) : null}

      {now || waiting ? (
        <View style={styles.actions}>
          <Button compact onPress={open}>
            Open
          </Button>
          {now ? (
            <Button mode="contained" icon="check" loading={busy} disabled={disabled} onPress={onComplete}>
              Complete
            </Button>
          ) : (
            <Button
              mode={isNext ? 'contained' : 'outlined'}
              icon={online ? 'send' : 'account-arrow-right-outline'}
              loading={busy}
              disabled={disabled || blocked}
              onPress={onCall}>
              {online ? 'Send link & call' : 'Call in'}
            </Button>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  gap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.sm },
  counts: { flexDirection: 'row', gap: spacing.sm },
  count: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md },
  patient: { padding: spacing.md, gap: spacing.sm },
  dim: { opacity: 0.6 },
  serial: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: radius.sm },
});
