import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, SegmentedButtons, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { Bullets, EmptyState, ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { isNotFound } from '@/lib/api/client';
import { practiceApi } from '@/lib/api/practice';
import type { VisitSummary } from '@/lib/api/practice-types';
import { whenLabel } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

const lines = (s: string) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

/** After-visit summary: the AI drafts it from the doctor's notes; the doctor edits and publishes it. */
export default function VisitSummaryScreen() {
  const { colors } = useAppTheme();
  const { appointmentId } = useLocalSearchParams<{ appointmentId: string }>();
  const summary = useRequest(practiceApi.summary, { auto: [appointmentId], deps: [appointmentId] });
  const [lang, setLang] = useState<'bn' | 'en'>('bn');
  const [form, setForm] = useState({ overview: '', diagnosis: '', advice: '', followUp: '', warningSigns: '' });
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<'generate' | 'save' | 'publish' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const s = summary.data;

  useEffect(() => {
    if (!s) return;
    setForm({
      overview: s.overview,
      diagnosis: s.diagnosis,
      advice: s.advice.join('\n'),
      followUp: s.followUp,
      warningSigns: s.warningSigns.join('\n'),
    });
    setDirty(false);
  }, [s]);

  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setDirty(true);
  };

  const run = async (kind: 'generate' | 'save' | 'publish', fn: () => Promise<VisitSummary>, done: string) => {
    setBusy(kind);
    setError(null);
    try {
      summary.setData(await fn());
      setSnack(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const patch = () => ({
    overview: form.overview.trim(),
    diagnosis: form.diagnosis.trim(),
    advice: lines(form.advice),
    followUp: form.followUp.trim(),
    warningSigns: lines(form.warningSigns),
  });

  const save = () => run('save', () => practiceApi.updateSummary(appointmentId, patch()), 'Changes saved');
  const publish = () =>
    run(
      'publish',
      async () => {
        setConfirm(false);
        if (dirty) await practiceApi.updateSummary(appointmentId, patch());
        return practiceApi.publishSummary(appointmentId);
      },
      'Published. The patient can read it now.',
    );
  const generate = () =>
    run('generate', () => practiceApi.generateSummary(appointmentId, lang), 'Draft ready. Read it carefully before publishing.');

  if (summary.loading && !s) {
    return (
      <SubScreen>
        <LoadingState label="Loading…" />
      </SubScreen>
    );
  }

  // nothing yet: offer to draft one
  if (!s) {
    const missing = isNotFound(summary.rawError);
    return (
      <SubScreen>
        {missing ? (
          <>
            <EmptyState
              icon="text-box-plus-outline"
              title="No summary yet"
              body="The AI writes a plain-language draft from your consultation notes and the issued prescription. Nothing reaches the patient until you publish it."
            />
            <Text variant="labelLarge">Patient’s language</Text>
            <SegmentedButtons
              value={lang}
              onValueChange={(v) => setLang(v as 'bn' | 'en')}
              buttons={[
                { value: 'bn', label: 'বাংলা' },
                { value: 'en', label: 'English' },
              ]}
            />
            <Button mode="contained" icon="robot-outline" loading={busy === 'generate'} disabled={!!busy} onPress={() => void generate()}>
              Draft with AI
            </Button>
          </>
        ) : (
          <ErrorNotice message={summary.error ?? 'Could not load.'} onRetry={() => void summary.run(appointmentId)} />
        )}
        {error ? <ErrorNotice message={error} /> : null}
      </SubScreen>
    );
  }

  const published = s.status === 'PUBLISHED';

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        published ? null : (
          <View style={styles.footer}>
            <Button mode="outlined" style={styles.flex} loading={busy === 'save'} disabled={!!busy || !dirty} onPress={() => void save()}>
              Save
            </Button>
            <Button mode="contained" icon="send" style={styles.flex} loading={busy === 'publish'} disabled={!!busy || !form.overview.trim()} onPress={() => setConfirm(true)}>
              Publish
            </Button>
          </View>
        )
      }>
      <View style={styles.rowBetween}>
        <StatusPill tone={published ? 'good' : 'warning'} label={published ? 'Published' : 'Draft · not visible to the patient'} icon={published ? 'check-circle' : 'pencil'} />
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          {s.language === 'bn' ? 'বাংলা' : 'English'}
        </Text>
      </View>

      {!published ? (
        <View style={[styles.banner, { backgroundColor: colors.warningContainer }]}>
          <Icon name="robot-outline" size={18} color={colors.onWarning} />
          <Text variant="bodySmall" style={styles.flex}>
            Drafted by AI from your notes. Read every line: the patient will take it as your words. Remove anything you did not say.
          </Text>
        </View>
      ) : (
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          Published {s.publishedAt ? whenLabel(s.publishedAt) : ''}. It can no longer be changed.
        </Text>
      )}

      <Field label="What happened" value={form.overview} onChange={set('overview')} readOnly={published} multiline />
      <Field label="Diagnosis, in plain words" value={form.diagnosis} onChange={set('diagnosis')} readOnly={published} multiline />
      <Field label="Advice (one per line)" value={form.advice} onChange={set('advice')} readOnly={published} multiline />
      <Field label="Follow-up" value={form.followUp} onChange={set('followUp')} readOnly={published} multiline />
      <Field label="Come back urgently if… (one per line)" value={form.warningSigns} onChange={set('warningSigns')} readOnly={published} multiline />

      <Group label="Medicines (from the issued prescription)">
        <View style={styles.pad}>
          {s.medicines.length ? (
            <Bullets items={s.medicines.map((m) => `${[m.name, m.strength].filter(Boolean).join(' ')}: ${m.dose.text}`)} icon="pill" />
          ) : (
            <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
              No issued prescription. Issue it first if you want medicines in the summary, then draft again.
            </Text>
          )}
        </View>
      </Group>

      {!published ? (
        <Button mode="text" icon="refresh" loading={busy === 'generate'} disabled={!!busy} onPress={() => void generate()}>
          Draft again from my notes
        </Button>
      ) : null}
      {error ? <ErrorNotice message={error} /> : null}

      <Portal>
        <Dialog visible={confirm} onDismiss={() => setConfirm(false)}>
          <Dialog.Icon icon="send" />
          <Dialog.Title style={styles.center}>Publish to the patient?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">You confirm you have read it and it matches what you told the patient. It cannot be changed after this.</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirm(false)}>Read again</Button>
            <Button onPress={() => void publish()}>Publish</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

function Field({ label, value, onChange, readOnly, multiline }: { label: string; value: string; onChange: (v: string) => void; readOnly: boolean; multiline?: boolean }) {
  const { colors } = useAppTheme();
  if (readOnly) {
    if (!value.trim()) return null;
    return (
      <View style={styles.read}>
        <Text variant="labelLarge" style={{ color: colors.onSurfaceVariant }}>
          {label.replace(/ \(one per line\)/, '')}
        </Text>
        <Text variant="bodyMedium">{value}</Text>
      </View>
    );
  }
  return <TextInput mode="outlined" label={label} value={value} onChangeText={onChange} multiline={multiline} maxLength={3000} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  pad: { padding: spacing.lg },
  read: { gap: spacing.xs },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  footer: { flexDirection: 'row', gap: spacing.sm },
});
