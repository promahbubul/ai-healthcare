import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Dialog, Divider, List, Portal, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { Bullets, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { isNotFound } from '@/lib/api/client';
import { practiceApi } from '@/lib/api/practice';
import type { ApptAction, DoctorAppointment, DoctorIntake } from '@/lib/api/practice-types';
import { formatTime } from '@/lib/appointments-store';
import { VideoCallCard } from '@/components/practice/video-call-card';
import { APPT_STATUS, patientLine, typeIcon, typeLabel, useOnFocus, whenLabel } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

type Simple = 'confirm' | 'checkIn' | 'start' | 'noShow';

const ACTION_BUTTON: Record<Simple, { label: string; icon: string; done: string }> = {
  confirm: { label: 'Confirm booking', icon: 'calendar-check', done: 'Booking confirmed. The patient is notified.' },
  checkIn: { label: 'Mark arrived', icon: 'account-check-outline', done: 'Patient marked as arrived' },
  start: { label: 'Start consultation', icon: 'play', done: 'Consultation started' },
  noShow: { label: 'Patient did not come', icon: 'account-off-outline', done: 'Marked as no-show' },
};

/** Consultation workspace: the visit, the patient's pre-visit form, notes, prescription and summary. */
export default function ConsultationScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const appt = useRequest(practiceApi.appointment);
  const { run } = appt;
  const load = useCallback(() => run(id), [run, id]);
  useOnFocus(load);

  const [snack, setSnack] = useState<string | null>(null);
  const [busy, setBusy] = useState<ApptAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'complete' | 'cancel' | null>(null);

  const a = appt.data;

  const act = async (action: ApptAction, fn: () => Promise<DoctorAppointment>, done: string) => {
    setBusy(action);
    setActionError(null);
    try {
      appt.setData(await fn());
      setSnack(done);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  if (appt.loading && !a) {
    return (
      <SubScreen>
        <LoadingState label="Loading appointment…" />
      </SubScreen>
    );
  }
  if (!a) {
    return (
      <SubScreen>
        <ErrorNotice message={isNotFound(appt.rawError) ? 'This appointment was not found.' : (appt.error ?? 'Could not load.')} onRetry={() => void load()} />
      </SubScreen>
    );
  }

  const status = APPT_STATUS[a.status];
  const can = (x: ApptAction) => a.allowedActions.includes(x);
  const started = a.status === 'IN_PROGRESS' || a.status === 'COMPLETED';
  // "Mark arrived" is for the clinic; an online patient joins the Meet instead of arriving
  const simple = (['start', 'confirm', 'checkIn', 'noShow'] as Simple[]).filter((x) => can(x) && !(x === 'checkIn' && a.type === 'ONLINE'));
  const prescriptions = a.consultation?.prescriptions ?? [];
  const draft = prescriptions.find((p) => p.status === 'DRAFT');

  return (
    <SubScreen snackbar={snack} onDismissSnackbar={() => setSnack(null)}>
      {/* the visit */}
      <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
        <Card.Content style={styles.gap}>
          <View style={styles.rowBetween}>
            <Text variant="titleLarge" style={[styles.bold, styles.flex]}>
              {a.patient.fullName}
            </Text>
            <StatusPill tone={status.tone} label={status.label} icon={status.icon} />
          </View>
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            {patientLine(a.patient) || 'Age not given'}
          </Text>
          <View style={styles.row}>
            <Icon name={typeIcon(a.type)} size={18} color={colors.primary} />
            <Text variant="bodyMedium">
              {typeLabel(a.type)} · {whenLabel(a.startsAt)}–{formatTime(a.endsAt)}
            </Text>
          </View>
          {a.clinic ? (
            <View style={styles.row}>
              <Icon name="map-marker-outline" size={18} color={colors.primary} />
              <Text variant="bodyMedium">{[a.clinic.name, a.clinic.city].filter(Boolean).join(', ')}</Text>
            </View>
          ) : null}
          {a.reason ? (
            <View style={[styles.quote, { backgroundColor: colors.surfaceVariant }]}>
              <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
                Reason for visit (from the patient)
              </Text>
              <Text variant="bodyMedium">{a.reason}</Text>
            </View>
          ) : null}
          {a.cancellationReason ? (
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              Cancelled: {a.cancellationReason}
            </Text>
          ) : null}
          <Button mode="text" icon="folder-account-outline" compact style={styles.left} onPress={() => router.push(`/practice/patient/${a.patient.id}` as Href)}>
            Open patient chart
          </Button>
        </Card.Content>
      </Card>

      {a.type === 'ONLINE' ? <VideoCallCard key={a.status} appointment={a} onMessage={setSnack} /> : null}

      {/* what can be done now (only what the backend allows) */}
      {simple.length || can('complete') || can('cancel') ? (
        <View style={styles.actions}>
          {simple.map((x) => (
            <Button
              key={x}
              mode={x === 'noShow' ? 'outlined' : 'contained'}
              icon={ACTION_BUTTON[x].icon}
              loading={busy === x}
              disabled={!!busy}
              onPress={() =>
                void act(
                  x,
                  () => (x === 'confirm' ? practiceApi.confirm(a.id) : x === 'checkIn' ? practiceApi.checkIn(a.id) : x === 'start' ? practiceApi.start(a.id) : practiceApi.noShow(a.id)),
                  ACTION_BUTTON[x].done,
                )
              }>
              {ACTION_BUTTON[x].label}
            </Button>
          ))}
          {can('complete') ? (
            <Button mode="contained" icon="check" disabled={!!busy} loading={busy === 'complete'} onPress={() => setDialog('complete')}>
              Finish consultation
            </Button>
          ) : null}
          {can('cancel') ? (
            <Button mode="text" textColor={colors.error} disabled={!!busy} onPress={() => setDialog('cancel')}>
              Cancel appointment
            </Button>
          ) : null}
        </View>
      ) : null}
      {!simple.length && (a.status === 'CONFIRMED' || a.status === 'CHECKED_IN') ? (
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          You can start the consultation up to 15 minutes before the booked time.
        </Text>
      ) : null}
      {actionError ? <ErrorNotice message={actionError} /> : null}

      <IntakeSection appointmentId={a.id} />

      {/* notes */}
      {started ? <NotesSection appointment={a} canAdd={can('addNote')} onSaved={(v) => appt.setData(v)} /> : null}

      {/* prescription and summary */}
      {started ? (
        <Group label="Prescription & summary">
          {prescriptions.map((p, i) => (
            <View key={p.id}>
              {i ? <Divider /> : null}
              <List.Item
                title={p.status === 'DRAFT' ? 'Prescription draft' : p.status === 'ISSUED' ? 'Prescription issued' : 'Prescription cancelled'}
                description={p.issuedAt ? `Issued ${whenLabel(p.issuedAt)}` : 'Not sent to the patient yet'}
                left={(lp) => <List.Icon {...lp} icon="prescription" color={colors.primary} />}
                right={(rp) => <List.Icon {...rp} icon="chevron-right" />}
                onPress={() => router.push(`/practice/prescription/${a.id}?prescriptionId=${p.id}` as Href)}
              />
            </View>
          ))}
          {!draft ? (
            <>
              {prescriptions.length ? <Divider /> : null}
              <List.Item
                title={prescriptions.some((p) => p.status === 'ISSUED') ? 'Write another prescription' : 'Write prescription'}
                left={(lp) => <List.Icon {...lp} icon="plus" color={colors.primary} />}
                onPress={() => router.push(`/practice/prescription/${a.id}` as Href)}
              />
            </>
          ) : null}
          <Divider />
          <List.Item
            title="After-visit summary"
            description="AI drafts it from your notes; you check and publish"
            left={(lp) => <List.Icon {...lp} icon="text-box-check-outline" color={colors.primary} />}
            right={(rp) => <List.Icon {...rp} icon="chevron-right" />}
            onPress={() => router.push(`/practice/summary/${a.id}` as Href)}
          />
        </Group>
      ) : null}

      {a.consultation?.followUpPlans.length ? (
        <Group label="Follow-up">
          {a.consultation.followUpPlans.map((f) => (
            <List.Item
              key={f.id}
              title={f.instructions}
              titleNumberOfLines={3}
              description={f.dueAt ? `By ${whenLabel(f.dueAt)}` : undefined}
              left={(lp) => <List.Icon {...lp} icon="calendar-refresh" color={colors.primary} />}
            />
          ))}
        </Group>
      ) : null}

      <CompleteDialog
        visible={dialog === 'complete'}
        onDismiss={() => setDialog(null)}
        onSubmit={(instructions) => {
          setDialog(null);
          void act('complete', () => practiceApi.complete(a.id, instructions ? { followUp: { instructions } } : {}), 'Consultation finished');
        }}
      />
      <CancelDialog
        visible={dialog === 'cancel'}
        onDismiss={() => setDialog(null)}
        onSubmit={(reason) => {
          setDialog(null);
          void act('cancel', () => practiceApi.cancel(a.id, reason), 'Appointment cancelled. The patient is notified.');
        }}
      />
    </SubScreen>
  );
}

// ───────── pre-visit form ─────────

function IntakeSection({ appointmentId }: { appointmentId: string }) {
  const { colors } = useAppTheme();
  const intake = useRequest(practiceApi.intake, { auto: [appointmentId], deps: [appointmentId] });
  const [showAnswers, setShowAnswers] = useState(false);

  if (intake.loading) return <LoadingState label="Loading pre-visit form…" />;
  if (!intake.data) {
    return (
      <Group label="Pre-visit form">
        <List.Item
          title={isNotFound(intake.rawError) ? 'Not sent yet' : 'Could not load'}
          description={isNotFound(intake.rawError) ? 'The patient has not filled in the pre-visit form.' : intake.error}
          left={(lp) => <List.Icon {...lp} icon="clipboard-text-outline" />}
        />
      </Group>
    );
  }
  const i: DoctorIntake = intake.data;
  const qText = (qid: string) => i.questions.find((q) => q.id === qid)?.text ?? 'Question';
  const allergies = i.onRecord.allergies;

  return (
    <Group label="Pre-visit form">
      <View style={styles.pad}>
        {i.redFlag ? (
          <View style={[styles.banner, { backgroundColor: colors.criticalContainer }]}>
            <Icon name="alert-octagon" size={20} color={colors.onCritical} />
            <Text variant="bodyMedium" style={[styles.flex, { color: colors.onCritical }]}>
              The patient’s answers matched an emergency warning sign. They were told to call 999.
            </Text>
          </View>
        ) : null}

        <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
          Main problem (patient’s words)
        </Text>
        <Text variant="bodyLarge">{i.chiefComplaint}</Text>
        {i.details ? <Text variant="bodyMedium">{i.details}</Text> : null}

        {i.summary ? (
          <View style={[styles.ai, { borderColor: colors.outlineVariant }]}>
            <View style={styles.row}>
              <Icon name="robot-outline" size={16} color={colors.primary} />
              <Text variant="labelMedium" style={{ color: colors.primary }}>
                AI summary of the patient’s answers · check with the patient
              </Text>
            </View>
            <Text variant="bodyMedium">{i.summary.summary}</Text>
            {i.summary.keySymptoms.length ? (
              <>
                <Text variant="labelLarge">Key symptoms</Text>
                <Bullets items={i.summary.keySymptoms} />
              </>
            ) : null}
            {i.summary.pointsToClarify.length ? (
              <>
                <Text variant="labelLarge">Ask about</Text>
                <Bullets items={i.summary.pointsToClarify} icon="help-circle-outline" />
              </>
            ) : null}
          </View>
        ) : null}

        <Text variant="labelLarge">On record</Text>
        <View style={[styles.banner, { backgroundColor: allergies.length ? colors.warningContainer : colors.surfaceVariant }]}>
          <Icon name="alert" size={18} color={allergies.length ? colors.onWarning : colors.onSurfaceVariant} />
          <Text variant="bodyMedium" style={styles.flex}>
            Allergies:{' '}
            {allergies.length ? allergies.map((x) => `${x.allergen}${x.reaction ? ` (${x.reaction})` : ''}`).join(', ') : 'none recorded'}
          </Text>
        </View>
        {i.onRecord.medications.length ? (
          <Text variant="bodyMedium">Medicines: {i.onRecord.medications.map((m) => [m.medicationName, m.strength].filter(Boolean).join(' ')).join(', ')}</Text>
        ) : null}
        {i.onRecord.conditions.length ? (
          <Text variant="bodyMedium">Conditions: {i.onRecord.conditions.map((c) => c.conditionName).join(', ')}</Text>
        ) : null}

        <Button mode="text" compact style={styles.left} icon={showAnswers ? 'chevron-up' : 'chevron-down'} onPress={() => setShowAnswers((v) => !v)}>
          {showAnswers ? 'Hide answers' : `Patient’s answers (${i.answers.length})`}
        </Button>
        {showAnswers
          ? i.answers.map((x) => (
              <View key={x.questionId} style={styles.answer}>
                <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                  {qText(x.questionId)}
                </Text>
                <Text variant="bodyMedium">{x.answer}</Text>
              </View>
            ))
          : null}
      </View>
    </Group>
  );
}

// ───────── notes ─────────

function NotesSection({ appointment: a, canAdd, onSaved }: { appointment: DoctorAppointment; canAdd: boolean; onSaved: (a: DoctorAppointment) => void }) {
  const { colors } = useAppTheme();
  const [text, setText] = useState('');
  const save = useRequest(practiceApi.addNote);
  const notes = a.consultation?.notes ?? [];

  const add = async () => {
    const note = text.trim();
    if (!note) return;
    const updated = await save.run(a.id, note);
    if (updated) {
      onSaved(updated);
      setText('');
    }
  };

  return (
    <Group label={`Consultation notes (${notes.length})`}>
      <View style={styles.pad}>
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          Only you see these. The after-visit summary is written from them.
        </Text>
        {notes.map((n) => (
          <View key={n.id} style={[styles.note, { backgroundColor: colors.surfaceVariant }]}>
            <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
              {whenLabel(n.createdAt)}
            </Text>
            <Text variant="bodyMedium">{n.note}</Text>
          </View>
        ))}
        {canAdd ? (
          <>
            <TextInput
              mode="outlined"
              placeholder="Findings, diagnosis, advice, follow-up…"
              value={text}
              onChangeText={setText}
              multiline
              numberOfLines={4}
              maxLength={10_000}
            />
            <Button mode="contained-tonal" icon="content-save-outline" style={styles.left} loading={save.loading} disabled={save.loading || !text.trim()} onPress={() => void add()}>
              Save note
            </Button>
            {save.error ? <ErrorNotice message={save.error} /> : null}
          </>
        ) : null}
      </View>
    </Group>
  );
}

// ───────── dialogs ─────────

function CompleteDialog({ visible, onDismiss, onSubmit }: { visible: boolean; onDismiss: () => void; onSubmit: (followUp: string | null) => void }) {
  const [text, setText] = useState('');
  const t = text.trim();
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>Finish consultation?</Dialog.Title>
        <Dialog.Content style={styles.gap}>
          <Text variant="bodyMedium">You can still add notes and write the prescription for 7 days.</Text>
          <TextInput mode="outlined" label="Follow-up (optional)" placeholder="e.g. HbA1c test, then come back in 3 months" value={text} onChangeText={setText} multiline />
          {t && t.length < 3 ? <Text variant="bodySmall">Write a little more, or leave it empty.</Text> : null}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Not yet</Button>
          <Button disabled={!!t && t.length < 3} onPress={() => onSubmit(t || null)}>
            Finish
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

function CancelDialog({ visible, onDismiss, onSubmit }: { visible: boolean; onDismiss: () => void; onSubmit: (reason: string) => void }) {
  const [text, setText] = useState('');
  const t = text.trim();
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss}>
        <Dialog.Title>Cancel this appointment?</Dialog.Title>
        <Dialog.Content style={styles.gap}>
          <Text variant="bodyMedium">The patient is told right away. Please give a reason they will understand.</Text>
          <TextInput mode="outlined" label="Reason" placeholder="e.g. Emergency at the hospital" value={text} onChangeText={setText} />
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Keep it</Button>
          <Button disabled={t.length < 3} onPress={() => onSubmit(t)}>
            Cancel appointment
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  gap: { gap: spacing.sm },
  pad: { padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  left: { alignSelf: 'flex-start' },
  quote: { padding: spacing.md, borderRadius: radius.md, gap: 2 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  ai: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  note: { padding: spacing.md, borderRadius: radius.md, gap: 2 },
  answer: { gap: 2, paddingVertical: spacing.xs },
});
