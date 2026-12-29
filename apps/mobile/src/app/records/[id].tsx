import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, Divider, IconButton, List, Portal, Text, TextInput } from 'react-native-paper';

import { ChoiceChips } from '@/components/choice-chips';
import { Icon } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppointments } from '@/lib/appointments-store';
import { formatBytes } from '@/lib/credential-upload';
import { useKnownDoctors } from '@/lib/doctors-store';
import { recordTools, type RecordShare } from '@/lib/record-tools';
import { RECORD_TYPE_LABEL, recordsStore, shortDate, useRecords } from '@/lib/records-store';
import { spacing } from '@/theme';

/** One uploaded record: open, explain (lab reports), share with a doctor, rename or delete. */
export default function RecordScreen() {
  const { colors } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { records } = useRecords();
  const record = records.find((r) => r.id === id);
  const [busy, setBusy] = useState<'open' | 'delete' | 'rename' | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [shares, setShares] = useState<RecordShare[] | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareDoctor, setShareDoctor] = useState<string | undefined>();
  const [shareDays, setShareDays] = useState(30);
  const [sharing, setSharing] = useState(false);
  const { appointments } = useAppointments();
  const known = useKnownDoctors();
  // doctors the patient has booked with, most recent first
  const myDoctors = useMemo(() => {
    const ids = [...new Set([...appointments].sort((a, b) => b.startsAt.localeCompare(a.startsAt)).map((a) => a.doctorId))];
    return ids.map((d) => ({ id: d, name: known[d]?.name ?? 'Doctor' })).filter((d) => known[d.id]);
  }, [appointments, known]);

  useEffect(() => {
    let live = true;
    recordTools.shares(id).then(
      (list) => live && setShares(list),
      () => live && setShares([]),
    );
    return () => {
      live = false;
    };
  }, [id]);

  if (!record) {
    return (
      <SubScreen>
        <View style={styles.missing}>
          <Icon name="file-question-outline" size={44} color={colors.onSurfaceVariant} />
          <Text variant="titleMedium">Record not found</Text>
          <Button mode="contained" onPress={() => router.back()}>
            Go back
          </Button>
        </View>
      </SubScreen>
    );
  }

  const checking = record.status === 'QUARANTINED';

  const open = async () => {
    setBusy('open');
    const res = await recordsStore.fileUrl(record.id);
    setBusy(null);
    if (typeof res === 'string') setSnack(res);
    else await WebBrowser.openBrowserAsync(res.url);
  };

  const rename = async () => {
    const t = title.trim();
    if (!t) return;
    setBusy('rename');
    const err = await recordsStore.rename(record.id, t);
    setBusy(null);
    setRenameOpen(false);
    setSnack(err ?? 'Renamed');
  };

  const remove = async () => {
    setBusy('delete');
    const err = await recordsStore.remove(record.id);
    setBusy(null);
    setDeleteOpen(false);
    if (err) setSnack(err);
    else router.back();
  };

  const share = async () => {
    const doctor = myDoctors.find((d) => d.id === shareDoctor);
    if (!doctor) return;
    setSharing(true);
    try {
      setShares(await recordTools.share(record.id, doctor, shareDays));
      setShareOpen(false);
      setShareDoctor(undefined);
      setSnack(`${doctor.name} can see this for ${shareDays} days`);
    } catch (err) {
      setSnack((err as Error).message);
    } finally {
      setSharing(false);
    }
  };

  const revoke = async (s: RecordShare) => {
    try {
      setShares(await recordTools.revoke(record.id, s.id));
      setSnack(`${s.doctor.fullName} can no longer see it`);
    } catch (err) {
      setSnack((err as Error).message);
    }
  };

  const activeShares = (shares ?? []).filter((s) => s.active);

  return (
    <SubScreen
      snackbar={snack}
      onDismissSnackbar={() => setSnack(null)}
      footer={
        <Button mode="contained" icon="file-eye-outline" onPress={() => void open()} loading={busy === 'open'} disabled={checking || !!busy}>
          Open file
        </Button>
      }>
      <Stack.Screen options={{ title: RECORD_TYPE_LABEL[record.recordType] }} />
      <View style={styles.head}>
        <Text variant="headlineSmall" style={styles.bold}>
          {record.title}
        </Text>
        {checking ? (
          <StatusPill tone="warning" icon="shield-search" label="Being checked: it can be opened once the check is done" />
        ) : null}
      </View>

      <Group label="Details">
        <List.Item title="Type" description={RECORD_TYPE_LABEL[record.recordType]} left={(p) => <List.Icon {...p} icon="tag-outline" />} />
        <Divider />
        <List.Item
          title="Date on the paper"
          description={record.documentDate ? shortDate(record.documentDate) : 'Not given'}
          left={(p) => <List.Icon {...p} icon="calendar-outline" />}
        />
        <Divider />
        <List.Item title="From" description={record.issuingFacility ?? 'Not given'} left={(p) => <List.Icon {...p} icon="hospital-building" />} />
        <Divider />
        <List.Item
          title="File"
          description={`${record.mimeType === 'application/pdf' ? 'PDF' : 'Photo'} · ${formatBytes(record.sizeBytes)} · added ${shortDate(record.createdAt)}`}
          left={(p) => <List.Icon {...p} icon="paperclip" />}
        />
      </Group>

      {record.recordType === 'LAB_REPORT' && !checking ? (
        <Group>
          <List.Item
            title="Explain this report"
            description="AI explains each result in simple words"
            left={(p) => <List.Icon {...p} icon="robot-outline" color={colors.primary} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => router.push({ pathname: '/records/explain/[id]', params: { id: record.id } })}
          />
        </Group>
      ) : null}

      <Group label="Doctors who can see it">
        {activeShares.map((s, i) => (
          <View key={s.id}>
            {i ? <Divider /> : null}
            <List.Item
              title={s.doctor.fullName}
              description={s.expiresAt ? `Until ${shortDate(s.expiresAt)}` : 'No end date'}
              left={(p) => <List.Icon {...p} icon="account-eye-outline" />}
              right={() => (
                <IconButton icon="close" accessibilityLabel={`Stop sharing with ${s.doctor.fullName}`} onPress={() => void revoke(s)} />
              )}
            />
          </View>
        ))}
        {activeShares.length ? <Divider /> : null}
        <List.Item
          title={activeShares.length ? 'Share with another doctor' : 'Share with a doctor'}
          description={shares === null ? 'Loading…' : activeShares.length ? undefined : 'Only you can see it now'}
          left={(p) => <List.Icon {...p} icon="share-variant-outline" color={colors.primary} />}
          onPress={checking ? undefined : () => setShareOpen(true)}
          disabled={checking}
        />
      </Group>

      <View style={styles.actions}>
        <Button
          mode="outlined"
          icon="pencil-outline"
          onPress={() => {
            setTitle(record.title);
            setRenameOpen(true);
          }}
          disabled={!!busy}>
          Rename
        </Button>
        <Button mode="outlined" icon="trash-can-outline" textColor={colors.error} onPress={() => setDeleteOpen(true)} disabled={!!busy}>
          Delete
        </Button>
      </View>

      <Portal>
        <Dialog visible={renameOpen} onDismiss={() => setRenameOpen(false)}>
          <Dialog.Title>Rename</Dialog.Title>
          <Dialog.Content>
            <TextInput mode="outlined" label="Title" value={title} onChangeText={(t) => setTitle(t.slice(0, 200))} autoFocus />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setRenameOpen(false)}>Cancel</Button>
            <Button onPress={() => void rename()} loading={busy === 'rename'} disabled={!title.trim() || !!busy}>
              Save
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={shareOpen} onDismiss={() => setShareOpen(false)}>
          <Dialog.Title>Share with a doctor</Dialog.Title>
          <Dialog.Content style={styles.dialog}>
            {myDoctors.length ? (
              <>
                <ChoiceChips options={myDoctors.map((d) => ({ label: d.name, value: d.id }))} value={shareDoctor} onChange={setShareDoctor} />
                <Text variant="labelLarge">For how long</Text>
                <ChoiceChips
                  options={[
                    { label: '7 days', value: 7 },
                    { label: '30 days', value: 30 },
                    { label: '90 days', value: 90 },
                  ]}
                  value={shareDays}
                  onChange={(v) => setShareDays(v ?? 30)}
                />
                <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
                  The doctor can view and download this file until then. You can stop sharing any time, and you can see
                  when it was opened.
                </Text>
              </>
            ) : (
              <Text variant="bodyMedium">Book a visit first: you can share records with the doctors you have booked.</Text>
            )}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setShareOpen(false)}>Cancel</Button>
            <Button onPress={() => void share()} loading={sharing} disabled={!shareDoctor || sharing}>
              Share
            </Button>
          </Dialog.Actions>
        </Dialog>
        <Dialog visible={deleteOpen} onDismiss={() => setDeleteOpen(false)}>
          <Dialog.Title>Delete this record?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              {record.title} will be removed from your records, and doctors you shared it with can no longer see it.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDeleteOpen(false)}>Keep</Button>
            <Button textColor={colors.error} onPress={() => void remove()} loading={busy === 'delete'} disabled={!!busy}>
              Delete
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  missing: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl },
  head: { gap: spacing.sm },
  bold: { fontWeight: '700' },
  actions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
  dialog: { gap: spacing.md },
});
