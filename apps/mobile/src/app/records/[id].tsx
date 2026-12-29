import { router, Stack, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, Divider, List, Portal, Text, TextInput } from 'react-native-paper';

import { Icon } from '@/components/icon';
import { StatusPill } from '@/components/status-pill';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { formatBytes } from '@/lib/credential-upload';
import { RECORD_TYPE_LABEL, recordsStore, shortDate, useRecords } from '@/lib/records-store';
import { spacing } from '@/theme';

/** One uploaded record: open the file, rename it, or delete it. */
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
        {record.activeShares ? (
          <>
            <Divider />
            <List.Item
              title="Shared"
              description={`With ${record.activeShares} ${record.activeShares === 1 ? 'doctor' : 'doctors'}`}
              left={(p) => <List.Icon {...p} icon="account-eye-outline" />}
            />
          </>
        ) : null}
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
});
