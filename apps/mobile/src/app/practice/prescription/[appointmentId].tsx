import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Dialog, HelperText, IconButton, Portal, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { ErrorNotice, LoadingState } from '@/components/request-state';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { practiceApi } from '@/lib/api/practice';
import type { Prescription, PrescriptionItemInput } from '@/lib/api/practice-types';
import { patientLine, whenLabel } from '@/lib/practice';
import { useRequest } from '@/lib/use-request';
import { radius, spacing } from '@/theme';

type Item = { key: string; medicineName: string; strength: string; dosage: string; frequency: string; duration: string; instructions: string };

const FREQUENCIES = ['1+0+1', '1+0+0', '0+0+1', '1+1+1', '0+1+0'];
const DURATIONS = ['3 days', '5 days', '7 days', '14 days', '1 month', 'continue'];
const INSTRUCTIONS = ['After meals', 'Before meals', 'At bedtime', 'When needed'];
const MAX_ITEMS = 30;

const blank = (): Item => ({ key: Math.random().toString(36).slice(2), medicineName: '', strength: '', dosage: '1 tablet', frequency: '', duration: '', instructions: '' });

const fromRx = (p: Prescription): Item[] =>
  p.items.map((i) => ({
    key: i.id,
    medicineName: i.medicineName,
    strength: i.strength ?? '',
    dosage: i.dosage,
    frequency: i.frequency,
    duration: i.duration ?? '',
    instructions: i.instructions ?? '',
  }));

const toInput = (i: Item): PrescriptionItemInput => ({
  medicineName: i.medicineName.trim(),
  dosage: i.dosage.trim(),
  frequency: i.frequency.trim(),
  ...(i.strength.trim() ? { strength: i.strength.trim() } : {}),
  ...(i.duration.trim() ? { duration: i.duration.trim() } : {}),
  ...(i.instructions.trim() ? { instructions: i.instructions.trim() } : {}),
  route: 'oral',
});

/** Write, save as draft, and issue a prescription. Optional ?prescriptionId= opens an existing one. */
export default function PrescriptionScreen() {
  const { colors } = useAppTheme();
  const { appointmentId, prescriptionId } = useLocalSearchParams<{ appointmentId: string; prescriptionId?: string }>();
  const appt = useRequest(practiceApi.appointment, { auto: [appointmentId], deps: [appointmentId] });
  const existing = useRequest(practiceApi.prescription);
  const chart = useRequest(practiceApi.patientChart);

  const [rx, setRx] = useState<Prescription | null>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<Item[]>([blank()]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState<'save' | 'issue' | 'cancel' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [confirmIssue, setConfirmIssue] = useState(false);

  // load an existing prescription into the form
  useEffect(() => {
    if (!prescriptionId) return;
    void existing.run(prescriptionId).then((p) => {
      if (!p) return;
      setRx(p);
      setDiagnosis(p.diagnosis ?? '');
      setNotes(p.notes ?? '');
      setItems(fromRx(p));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prescriptionId]);

  // allergies on record, for the warning
  const patientId = appt.data?.patient.id;
  useEffect(() => {
    if (patientId) void chart.run(patientId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId]);

  const editable = !rx || rx.status === 'DRAFT';
  const allergies = chart.data?.allergies ?? [];
  const itemErrors = items.map((i) => ({
    name: !i.medicineName.trim() ? 'Medicine name' : null,
    dosage: !i.dosage.trim() ? 'Dose' : null,
    frequency: !i.frequency.trim() ? 'How often' : null,
  }));
  const invalid = itemErrors.some((e) => e.name || e.dosage || e.frequency);
  const allergyHit = (name: string) =>
    allergies.find((a) => name.trim().length > 2 && (name.toLowerCase().includes(a.allergen.toLowerCase()) || a.allergen.toLowerCase().includes(name.trim().toLowerCase())));

  const update = (key: string, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  const body = () => ({
    ...(diagnosis.trim() ? { diagnosis: diagnosis.trim() } : {}),
    ...(notes.trim() ? { notes: notes.trim() } : {}),
    items: items.map(toInput),
  });

  /** create or update the draft; returns it */
  const saveDraft = async (): Promise<Prescription | null> => {
    setTried(true);
    if (invalid) return null;
    const saved = rx ? await practiceApi.updatePrescription(rx.id, body()) : await practiceApi.createPrescription(appointmentId, body());
    setRx(saved);
    return saved;
  };

  const run = async (kind: 'save' | 'issue' | 'cancel', fn: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const onSave = () =>
    run('save', async () => {
      if (await saveDraft()) setSnack('Draft saved. The patient cannot see it yet.');
    });

  const onIssue = () =>
    run('issue', async () => {
      setConfirmIssue(false);
      const draft = await saveDraft();
      if (!draft) return;
      const issued = await practiceApi.issuePrescription(draft.id);
      setRx(issued);
      setSnack('Prescription sent to the patient');
      setTimeout(() => router.back(), 900);
    });

  const onCancel = () =>
    run('cancel', async () => {
      if (!rx) return;
      setRx(await practiceApi.cancelPrescription(rx.id, 'Cancelled by the doctor'));
      setSnack('Prescription cancelled. The patient is told.');
    });

  if (appt.loading || (prescriptionId && existing.loading && !rx)) {
    return (
      <SubScreen>
        <LoadingState label="Loading…" />
      </SubScreen>
    );
  }
  if (!appt.data) {
    return (
      <SubScreen>
        <ErrorNotice message={appt.error ?? 'Could not load the appointment.'} />
      </SubScreen>
    );
  }
  const a = appt.data;

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        editable ? (
          <View style={styles.footer}>
            <Button mode="outlined" style={styles.flex} loading={busy === 'save'} disabled={!!busy} onPress={() => void onSave()}>
              Save draft
            </Button>
            <Button
              mode="contained"
              icon="send"
              style={styles.flex}
              loading={busy === 'issue'}
              disabled={!!busy}
              onPress={() => {
                setTried(true);
                if (!invalid) setConfirmIssue(true);
              }}>
              Issue
            </Button>
          </View>
        ) : rx?.status === 'ISSUED' ? (
          <Button mode="text" textColor={colors.error} loading={busy === 'cancel'} disabled={!!busy} onPress={() => void onCancel()}>
            Cancel this prescription
          </Button>
        ) : null
      }>
      <Card mode="outlined" style={{ borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
        <Card.Content style={styles.gap}>
          <View style={styles.rowBetween}>
            <Text variant="titleMedium" style={styles.bold}>
              {a.patient.fullName}
            </Text>
            {rx ? (
              <StatusPill
                tone={rx.status === 'ISSUED' ? 'good' : rx.status === 'DRAFT' ? 'warning' : 'neutral'}
                label={rx.status === 'ISSUED' ? 'Issued' : rx.status === 'DRAFT' ? 'Draft' : 'Cancelled'}
              />
            ) : (
              <StatusPill tone="neutral" label="New" icon="file-document-edit-outline" />
            )}
          </View>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            {[patientLine(a.patient), whenLabel(a.startsAt)].filter(Boolean).join(' · ')}
          </Text>
          {rx?.issuedAt ? (
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              Issued {whenLabel(rx.issuedAt)}
            </Text>
          ) : null}
        </Card.Content>
      </Card>

      <View style={[styles.banner, { backgroundColor: allergies.length ? colors.warningContainer : colors.surfaceVariant }]}>
        <Icon name="alert" size={18} color={allergies.length ? colors.onWarning : colors.onSurfaceVariant} />
        <Text variant="bodyMedium" style={styles.flex}>
          {chart.loading
            ? 'Checking allergies on record…'
            : chart.error
              ? 'Allergies could not be loaded. Ask the patient.'
              : `Allergies: ${allergies.length ? allergies.map((x) => x.allergen).join(', ') : 'none recorded'}`}
        </Text>
      </View>

      <TextInput mode="outlined" label="Diagnosis" value={diagnosis} onChangeText={setDiagnosis} editable={editable} maxLength={500} />

      {items.map((item, idx) => {
        const e = itemErrors[idx];
        const hit = allergyHit(item.medicineName);
        return (
          <Group key={item.key} label={`Medicine ${idx + 1}`}>
            <View style={styles.pad}>
              <View style={styles.rowBetween}>
                <TextInput
                  mode="outlined"
                  dense
                  label="Medicine name *"
                  placeholder="e.g. Paracetamol"
                  value={item.medicineName}
                  onChangeText={(t) => update(item.key, { medicineName: t })}
                  editable={editable}
                  error={tried && !!e.name}
                  style={styles.flex}
                />
                {editable && items.length > 1 ? (
                  <IconButton icon="trash-can-outline" iconColor={colors.error} accessibilityLabel={`Remove medicine ${idx + 1}`} onPress={() => setItems((l) => l.filter((x) => x.key !== item.key))} />
                ) : null}
              </View>
              {hit ? (
                <View style={[styles.banner, { backgroundColor: colors.criticalContainer }]}>
                  <Icon name="alert-octagon" size={18} color={colors.onCritical} />
                  <Text variant="bodySmall" style={[styles.flex, { color: colors.onCritical }]}>
                    The patient reported an allergy to {hit.allergen}
                    {hit.reaction ? ` (${hit.reaction})` : ''}. Check before issuing.
                  </Text>
                </View>
              ) : null}
              <View style={styles.row}>
                <TextInput mode="outlined" dense label="Strength" placeholder="500 mg" value={item.strength} onChangeText={(t) => update(item.key, { strength: t })} editable={editable} style={styles.flex} />
                <TextInput mode="outlined" dense label="Dose *" value={item.dosage} onChangeText={(t) => update(item.key, { dosage: t })} editable={editable} error={tried && !!e.dosage} style={styles.flex} />
              </View>
              <TextInput mode="outlined" dense label="How often *" placeholder="1+0+1" value={item.frequency} onChangeText={(t) => update(item.key, { frequency: t })} editable={editable} error={tried && !!e.frequency} />
              {editable ? <Quick options={FREQUENCIES} value={item.frequency} onPick={(v) => update(item.key, { frequency: v })} /> : null}
              <TextInput mode="outlined" dense label="For how long" placeholder="7 days" value={item.duration} onChangeText={(t) => update(item.key, { duration: t })} editable={editable} />
              {editable ? <Quick options={DURATIONS} value={item.duration} onPick={(v) => update(item.key, { duration: v })} /> : null}
              <TextInput mode="outlined" dense label="Instructions" placeholder="After meals" value={item.instructions} onChangeText={(t) => update(item.key, { instructions: t })} editable={editable} />
              {editable ? <Quick options={INSTRUCTIONS} value={item.instructions} onPick={(v) => update(item.key, { instructions: v })} /> : null}
              {tried && (e.name || e.dosage || e.frequency) ? (
                <HelperText type="error">Needed: {[e.name, e.dosage, e.frequency].filter(Boolean).join(', ')}</HelperText>
              ) : null}
            </View>
          </Group>
        );
      })}

      {editable && items.length < MAX_ITEMS ? (
        <Button mode="outlined" icon="plus" onPress={() => setItems((l) => [...l, blank()])}>
          Add medicine
        </Button>
      ) : null}

      <TextInput mode="outlined" label="Advice for the patient" placeholder="Drink plenty of water, rest…" value={notes} onChangeText={setNotes} editable={editable} multiline maxLength={5000} />

      {rx?.cancellationReason ? (
        <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
          Cancelled: {rx.cancellationReason}
        </Text>
      ) : null}
      {error ? <ErrorNotice message={error} /> : null}

      <Portal>
        <Dialog visible={confirmIssue} onDismiss={() => setConfirmIssue(false)}>
          <Dialog.Icon icon="send" />
          <Dialog.Title style={styles.center}>Issue this prescription?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              {a.patient.fullName} will see it in the app. It cannot be edited after this; you can only cancel it and write a new one.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirmIssue(false)}>Check again</Button>
            <Button onPress={() => void onIssue()}>Issue</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

function Quick({ options, value, onPick }: { options: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => (
        <Chip key={o} compact selected={value === o} showSelectedCheck={false} onPress={() => onPick(o)}>
          {o}
        </Chip>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  center: { textAlign: 'center' },
  gap: { gap: spacing.xs },
  pad: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  footer: { flexDirection: 'row', gap: spacing.sm },
});
