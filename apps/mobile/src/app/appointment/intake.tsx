import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Dialog, IconButton, Portal, Text, TextInput } from 'react-native-paper';

import { ChoiceChips } from '@/components/choice-chips';
import { EmergencyCard } from '@/components/emergency-card';
import { Icon } from '@/components/icon';
import { ErrorNotice, LoadingState } from '@/components/request-state';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { intakeEmergency, serverIntake, type ServerIntake, type ServerIntakeQuestion } from '@/lib/api/ai-adapters';
import { errorMessage, isNotFound, USE_MOCK_API } from '@/lib/api/client';
import { api } from '@/lib/api/endpoints';
import type { AnswerValue, EmergencyGuidance, IntakeAnswers, IntakeForm, IntakeQuestion } from '@/lib/api/types';
import { useLocalize } from '@/lib/localize';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

async function loadIntake(appointmentId: string) {
  const [questions, form] = await Promise.all([
    api.intakeQuestions(appointmentId),
    api.intake(appointmentId).catch((err: unknown) => {
      if (isNotFound(err)) return null; // not started yet
      throw err;
    }),
  ]);
  return { ...questions, form };
}

const isAnswered = (v: AnswerValue | undefined) =>
  v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);

export default function IntakeScreen() {
  return USE_MOCK_API ? <DemoIntakeScreen /> : <ServerIntakeScreen />;
}

/**
 * Real API: the patient writes the main reason for the visit, the server (AI, or
 * fixed questions without it) asks a few follow-up questions, and the answers go
 * to the doctor once. POST /intake starts or restarts it, POST /intake/answers sends it.
 */
function ServerIntakeScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useRequest(serverIntake.get, { auto: [id], deps: [id] });
  const [intake, setIntake] = useState<ServerIntake | null>(null);
  const [editingReason, setEditingReason] = useState(false);
  const [complaint, setComplaint] = useState('');
  const [details, setDetails] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [emergency, setEmergency] = useState<EmergencyGuidance | null>(null);

  if (load.loading) {
    return (
      <SubScreen>
        <LoadingState label="Loading…" />
      </SubScreen>
    );
  }
  if (load.error) {
    return (
      <SubScreen>
        <ErrorNotice message={load.error} onRetry={() => load.run(id)} />
      </SubScreen>
    );
  }

  const current = intake ?? load.data;
  const submitted = current?.status === 'SUBMITTED';
  const askingReason = !current || editingReason;

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await serverIntake.start(id, complaint.trim(), details.trim() || undefined);
      setIntake(r);
      setAnswers({});
      setEditingReason(false);
      setEmergency(r.emergency ? intakeEmergency(r.emergency) : null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!current) return;
    setConfirmOpen(false);
    setBusy(true);
    setError(null);
    try {
      const r = await serverIntake.submit(
        id,
        current.questions.map((q) => ({ questionId: q.id, answer: (answers[q.id] ?? '').trim() })).filter((a) => a.answer),
      );
      setIntake(r);
      if (r.emergency) setEmergency(intakeEmergency(r.emergency));
      setSnack('Sent to your doctor');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const answered = current?.questions.filter((q) => (answers[q.id] ?? '').trim()).length ?? 0;

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        submitted ? null : askingReason ? (
          <Button mode="contained" icon="arrow-right" onPress={start} loading={busy} disabled={busy || complaint.trim().length < 3}>
            Next
          </Button>
        ) : (
          <Button mode="contained" icon="send" onPress={() => setConfirmOpen(true)} loading={busy} disabled={busy}>
            Send to doctor
          </Button>
        )
      }>
      {emergency ? <EmergencyCard emergency={emergency} /> : null}
      {error ? <ErrorNotice message={error} /> : null}

      {submitted ? (
        <View style={[styles.banner, { backgroundColor: colors.goodContainer }]}>
          <Icon name="check-circle" size={22} color={colors.onGood} />
          <Text variant="bodyMedium" style={[styles.flex, { color: colors.onGood }]}>
            Sent to your doctor{current?.submittedAt ? ` on ${new Date(current.submittedAt).toLocaleString('en-GB')}` : ''}. Your
            doctor reads it before the visit.
          </Text>
        </View>
      ) : null}

      {askingReason ? (
        <>
          <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
            Tell your doctor why you are coming, in Bangla or English. Next, we ask a few short questions about it.
          </Text>
          <TextInput
            mode="outlined"
            label="Main reason for the visit"
            placeholder="e.g. ৩ দিন ধরে জ্বর আর কাশি"
            value={complaint}
            onChangeText={(v) => setComplaint(v.slice(0, 1000))}
            multiline
          />
          <TextInput
            mode="outlined"
            label="Anything else (optional)"
            placeholder="When it started, what you tried, other problems"
            value={details}
            onChangeText={(v) => setDetails(v.slice(0, 2000))}
            multiline
            numberOfLines={4}
          />
          {current && !submitted ? (
            <Button onPress={() => setEditingReason(false)}>Keep my earlier answers</Button>
          ) : null}
        </>
      ) : current ? (
        <>
          <Group label="Reason for the visit">
            <Card.Content style={styles.answer}>
              <Text variant="bodyLarge">{current.chiefComplaint}</Text>
              {current.details ? (
                <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
                  {current.details}
                </Text>
              ) : null}
              {!submitted ? (
                <Button
                  compact
                  style={styles.start}
                  onPress={() => {
                    setComplaint(current.chiefComplaint);
                    setDetails(current.details ?? '');
                    setEditingReason(true);
                  }}>
                  Change
                </Button>
              ) : null}
            </Card.Content>
          </Group>

          {submitted
            ? current.answers.map((a) => (
                <Group key={a.questionId} label={a.question}>
                  <Card.Content style={styles.answer}>
                    <Text variant="bodyLarge">{a.answer}</Text>
                  </Card.Content>
                </Group>
              ))
            : current.questions.map((q) => (
                <Group key={q.id} label={q.text}>
                  <Card.Content style={styles.answer}>
                    <ServerAnswer question={q} value={answers[q.id] ?? ''} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
                  </Card.Content>
                </Group>
              ))}

          {!submitted ? (
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              {answered} of {current.questions.length} answered. Skip any you are not sure about.
            </Text>
          ) : null}
        </>
      ) : null}

      <Portal>
        <Dialog visible={confirmOpen} onDismiss={() => setConfirmOpen(false)}>
          <Dialog.Title>Send to your doctor?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">You cannot change the answers after sending. Your doctor will see them before the visit.</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirmOpen(false)}>Check again</Button>
            <Button onPress={submit}>Send</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

function ServerAnswer({ question, value, onChange }: { question: ServerIntakeQuestion; value: string; onChange: (v: string) => void }) {
  if (question.kind === 'YES_NO') {
    return (
      <ChoiceChips
        options={[
          { label: 'Yes', value: 'Yes' },
          { label: 'No', value: 'No' },
          { label: 'Not sure', value: 'Not sure' },
        ]}
        value={value || undefined}
        onChange={(v) => onChange(v ?? '')}
      />
    );
  }
  if (question.kind === 'SCALE_1_10') {
    return (
      <ChoiceChips
        options={Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), value: String(i + 1) }))}
        value={value || undefined}
        onChange={(v) => onChange(v ?? '')}
      />
    );
  }
  return <TextInput mode="outlined" multiline value={value} onChangeText={(v) => onChange(v.slice(0, 1000))} />;
}

function DemoIntakeScreen() {
  const { colors } = useAppTheme();
  const { t } = useLocalize();
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useRequest(loadIntake, { auto: [id], deps: [id] });
  // local edits / saved state; until then show the loaded draft or the profile pre-fill
  const [draft, setDraft] = useState<IntakeAnswers | null>(null);
  const [savedForm, setSavedForm] = useState<IntakeForm | null>(null);
  const [busy, setBusy] = useState<'save' | 'submit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [emergency, setEmergency] = useState<EmergencyGuidance | null>(null);

  if (load.loading) {
    return (
      <SubScreen>
        <LoadingState label="Loading questions…" />
      </SubScreen>
    );
  }
  if (load.error || !load.data) {
    return (
      <SubScreen>
        <ErrorNotice message={load.error ?? 'Could not load the questions'} onRetry={() => load.run(id)} />
      </SubScreen>
    );
  }

  const { questions } = load.data;
  const form = savedForm ?? load.data.form;
  const answers = draft ?? load.data.form?.answers ?? load.data.prefill;
  const submitted = form?.status === 'SUBMITTED';
  const missing = questions.filter((q) => q.required && !isAnswered(answers[q.id]));
  const set = (qid: string, v: AnswerValue | undefined) =>
    setDraft(() => {
      const next = { ...answers };
      if (v === undefined) delete next[qid];
      else next[qid] = v;
      return next;
    });

  const save = async () => {
    setBusy('save');
    setError(null);
    try {
      setSavedForm(await api.saveIntake(id, answers));
      setSnack('Draft saved');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    setConfirmOpen(false);
    setBusy('submit');
    setError(null);
    try {
      const saved = await api.saveIntake(id, answers);
      const res = await api.submitIntake(id);
      setSavedForm({ ...saved, status: 'SUBMITTED', submittedAt: res.submittedAt });
      setEmergency(res.emergency);
      setSnack('Sent to your doctor');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        submitted ? null : (
          <View style={styles.footerRow}>
            <Button mode="outlined" onPress={save} loading={busy === 'save'} disabled={!!busy} style={styles.flex}>
              Save draft
            </Button>
            <Button
              mode="contained"
              icon="send"
              onPress={() => setConfirmOpen(true)}
              loading={busy === 'submit'}
              disabled={!!busy || missing.length > 0}
              style={styles.flex}>
              Send to doctor
            </Button>
          </View>
        )
      }>
      {emergency ? <EmergencyCard emergency={emergency} /> : null}

      {submitted ? (
        <View style={[styles.banner, { backgroundColor: colors.goodContainer }]}>
          <Icon name="check-circle" size={22} color={colors.onGood} />
          <Text variant="bodyMedium" style={[styles.flex, { color: colors.onGood }]}>
            Sent to your doctor{form?.submittedAt ? ` on ${new Date(form.submittedAt).toLocaleString('en-GB')}` : ''}. The
            doctor sees a short summary of your answers before the visit.
          </Text>
        </View>
      ) : (
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          Answer a few questions so your doctor is ready for you. We filled in what we know from your profile, so please check
          it. Questions marked * are required.
        </Text>
      )}

      {error ? <ErrorNotice message={error} /> : null}

      {questions.map((q) => (
        <Group key={q.id} label={`${t(q.label)}${q.required ? ' *' : ''}`}>
          <Card.Content style={styles.answer}>
            <AnswerInput question={q} value={answers[q.id]} onChange={(v) => set(q.id, v)} readOnly={submitted} />
          </Card.Content>
        </Group>
      ))}

      {!submitted && missing.length ? (
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          Still needed: {missing.map((q) => t(q.label)).join(', ')}
        </Text>
      ) : null}

      <Portal>
        <Dialog visible={confirmOpen} onDismiss={() => setConfirmOpen(false)}>
          <Dialog.Title>Send to your doctor?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">You cannot change the answers after sending. Your doctor will see them before the visit.</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirmOpen(false)}>Check again</Button>
            <Button onPress={submit}>Send</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

function AnswerInput({
  question,
  value,
  onChange,
  readOnly,
}: {
  question: IntakeQuestion;
  value: AnswerValue | undefined;
  onChange: (v: AnswerValue | undefined) => void;
  readOnly: boolean;
}) {
  const { colors } = useAppTheme();
  const { t } = useLocalize();

  if (readOnly) {
    const text = Array.isArray(value) ? value.join(', ') : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : value;
    const option = question.options?.find((o) => o.value === value);
    return (
      <Text variant="bodyLarge" style={isAnswered(value) ? undefined : { color: colors.onSurfaceVariant }}>
        {option ? t(option.label) : isAnswered(value) ? String(text) : 'Not answered'}
      </Text>
    );
  }

  switch (question.type) {
    case 'boolean':
      return (
        <ChoiceChips
          options={[
            { label: 'Yes', value: 'yes' },
            { label: 'No', value: 'no' },
          ]}
          value={value === true ? 'yes' : value === false ? 'no' : undefined}
          onChange={(v) => onChange(v === undefined ? undefined : v === 'yes')}
        />
      );
    case 'choice':
      return (
        <ChoiceChips
          options={(question.options ?? []).map((o) => ({ label: t(o.label), value: o.value }))}
          value={typeof value === 'string' ? value : undefined}
          onChange={onChange}
        />
      );
    case 'number':
      return (
        <TextInput
          mode="outlined"
          dense
          keyboardType="number-pad"
          value={value === undefined ? '' : String(value)}
          onChangeText={(v) => {
            const digits = v.replace(/[^0-9]/g, '').slice(0, 5);
            onChange(digits ? Number(digits) : undefined);
          }}
        />
      );
    case 'multi':
      return <TagInput items={Array.isArray(value) ? value : []} onChange={(next) => onChange(next)} />;
    default:
      return (
        <TextInput
          mode="outlined"
          multiline
          value={typeof value === 'string' ? value : ''}
          onChangeText={(v) => onChange(v.slice(0, 1000))}
        />
      );
  }
}

function TagInput({ items, onChange }: { items: string[]; onChange: (next: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (v && !items.includes(v)) onChange([...items, v]);
    setDraft('');
  };
  return (
    <View style={styles.tagBox}>
      {items.length ? (
        <View style={styles.tags}>
          {items.map((item) => (
            <Chip key={item} onClose={() => onChange(items.filter((x) => x !== item))} closeIcon="close">
              {item}
            </Chip>
          ))}
        </View>
      ) : null}
      <View style={styles.addRow}>
        <TextInput mode="outlined" dense placeholder="Add" value={draft} onChangeText={setDraft} onSubmitEditing={add} style={styles.flex} />
        <IconButton icon="plus" mode="contained-tonal" onPress={add} accessibilityLabel="Add" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footerRow: { flexDirection: 'row', gap: spacing.sm },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md },
  answer: { paddingVertical: spacing.sm, gap: spacing.xs },
  start: { alignSelf: 'flex-start' },
  tagBox: { gap: spacing.sm },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
