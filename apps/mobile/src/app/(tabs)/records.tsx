import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Chip, Dialog, HelperText, Portal, SegmentedButtons, Snackbar, Text, TextInput } from 'react-native-paper';

import { Icon, type IconName } from '@/components/icon';
import { RecordCard } from '@/components/record-card';
import { Screen } from '@/components/screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { USE_MOCK_API } from '@/lib/api/client';
import { dobError, maskDob } from '@/lib/auth-store';
import { canUseCamera, formatBytes, pickCertificateFile, PickError, takeCertificatePhoto, type PickedFile } from '@/lib/credential-upload';
import { RECORD_TYPE_LABEL, recordsStore, shortDate, useRecords, type RecordType } from '@/lib/records-store';
import { radius, spacing } from '@/theme';

type Filter = 'all' | 'report' | 'prescription';

const TYPE_ICON: Record<RecordType, IconName> = {
  LAB_REPORT: 'file-document-outline',
  IMAGING_REPORT: 'radiology-box-outline',
  PRESCRIPTION: 'prescription',
  DISCHARGE_SUMMARY: 'hospital-box-outline',
  OTHER: 'file-outline',
};
const UPLOAD_TYPES: RecordType[] = ['LAB_REPORT', 'IMAGING_REPORT', 'PRESCRIPTION', 'DISCHARGE_SUMMARY', 'OTHER'];

/** one row of the list: an uploaded file or a prescription a doctor issued in the app */
type Row = { key: string; date: string; prescription: boolean; icon: IconName; title: string; subtitle: string; badge?: Parameters<typeof RecordCard>[0]['badge']; open: () => void };

export default function RecordsScreen() {
  const { colors } = useAppTheme();
  const { records, prescriptions, loading, error } = useRecords();
  const [filter, setFilter] = useState<Filter>('all');
  const [snack, setSnack] = useState<string | null>(null);
  const [picked, setPicked] = useState<PickedFile | null>(null);

  const rows = useMemo<Row[]>(() => {
    const files: Row[] = records.map((r) => ({
      key: `r:${r.id}`,
      date: r.documentDate ?? r.createdAt,
      prescription: r.recordType === 'PRESCRIPTION',
      icon: TYPE_ICON[r.recordType],
      title: r.title,
      subtitle: [RECORD_TYPE_LABEL[r.recordType], r.issuingFacility, shortDate(r.documentDate ?? r.createdAt)].filter(Boolean).join(' · '),
      badge: r.status === 'QUARANTINED' ? { label: 'Being checked', icon: 'shield-search', tone: 'warning' } : undefined,
      open: () => router.push({ pathname: '/records/[id]', params: { id: r.id } }),
    }));
    const fromDoctors: Row[] = prescriptions.map((p) => ({
      key: `p:${p.id}`,
      date: p.issuedAt ?? p.cancelledAt ?? '',
      prescription: true,
      icon: 'prescription',
      title: `Prescription — ${p.doctor.fullName}`,
      subtitle: ['From your consultation', shortDate(p.issuedAt)].filter(Boolean).join(' · '),
      badge:
        p.status === 'CANCELLED'
          ? { label: 'Cancelled by the doctor', icon: 'close-circle-outline', tone: 'warning' }
          : { label: `${p.items.length} ${p.items.length === 1 ? 'medicine' : 'medicines'}`, icon: 'pill', tone: 'neutral' },
      open: () => router.push({ pathname: '/records/prescription/[id]', params: { id: p.id } }),
    }));
    return [...files, ...fromDoctors].sort((a, b) => b.date.localeCompare(a.date));
  }, [records, prescriptions]);

  const list = rows.filter((r) => (filter === 'all' ? true : filter === 'prescription' ? r.prescription : !r.prescription));

  const pick = async (how: 'camera' | 'file') => {
    try {
      const f = how === 'camera' ? await takeCertificatePhoto() : await pickCertificateFile();
      if (f) setPicked(f);
    } catch (e) {
      setSnack(e instanceof PickError ? e.message : 'Could not open that file. Try another one.');
    }
  };

  return (
    <Screen title="Medical records" subtitle="Private to you and doctors you allow" onRefresh={USE_MOCK_API ? undefined : recordsStore.reload}>
      {/* upload */}
      <View style={[styles.upload, { borderColor: colors.primary, backgroundColor: colors.surface }]}>
        <View style={[styles.uploadIcon, { backgroundColor: colors.primaryContainer }]}>
          <Icon name="cloud-upload-outline" size={26} color={colors.onPrimaryContainer} />
        </View>
        <View style={styles.flex}>
          <Text variant="titleSmall">Upload a report or prescription</Text>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
            Photo or PDF, up to 10 MB. Only you can see it until you share it with a doctor.
          </Text>
        </View>
      </View>
      <View style={styles.uploadActions}>
        {canUseCamera ? (
          <Button mode="contained" icon="camera-outline" style={styles.flex} onPress={() => void pick('camera')}>
            Take photo
          </Button>
        ) : null}
        <Button mode={canUseCamera ? 'outlined' : 'contained'} icon="file-pdf-box" style={styles.flex} onPress={() => void pick('file')}>
          Choose file
        </Button>
      </View>

      <SegmentedButtons
        value={filter}
        onValueChange={(v) => setFilter(v as Filter)}
        buttons={[
          { value: 'all', label: 'All' },
          { value: 'report', label: 'Reports' },
          { value: 'prescription', label: 'Prescriptions' },
        ]}
      />

      <View style={styles.list}>
        {loading && !rows.length ? (
          <ActivityIndicator style={styles.empty} />
        ) : error && !rows.length ? (
          <View style={styles.empty}>
            <Text variant="bodyMedium">{error}</Text>
            <Button onPress={() => void recordsStore.reload()}>Try again</Button>
          </View>
        ) : list.length ? (
          list.map((r) => <RecordCard key={r.key} icon={r.icon} title={r.title} subtitle={r.subtitle} badge={r.badge} onPress={r.open} />)
        ) : (
          <View style={styles.empty}>
            <Icon name="folder-open-outline" size={40} color={colors.onSurfaceVariant} />
            <Text variant="titleSmall">{filter === 'prescription' ? 'No prescriptions yet' : 'No records yet'}</Text>
            <Text variant="bodySmall" style={[styles.center, { color: colors.onSurfaceVariant }]}>
              {filter === 'prescription'
                ? 'Prescriptions from your consultations appear here. You can also upload a paper one.'
                : 'Upload a lab report, X-ray or prescription to keep it with you.'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.privacy}>
        <Icon name="lock-outline" size={16} color={colors.onSurfaceVariant} />
        <Text variant="bodySmall" style={[styles.flex, { color: colors.onSurfaceVariant }]}>
          Records are encrypted. Doctors see them only after you give consent, and you can withdraw it any time in
          Profile → Consent.
        </Text>
      </View>

      <UploadDialog
        file={picked}
        onClose={() => setPicked(null)}
        onDone={(msg) => {
          setPicked(null);
          setSnack(msg);
        }}
      />
      <Portal>
        <Snackbar visible={!!snack} onDismiss={() => setSnack(null)} duration={3500}>
          {snack ?? ''}
        </Snackbar>
      </Portal>
    </Screen>
  );
}

/** what the file is, a title, and (optionally) the date on it and who issued it; then upload */
function UploadDialog({ file, onClose, onDone }: { file: PickedFile | null; onClose: () => void; onDone: (message: string) => void }) {
  const [type, setType] = useState<RecordType>('LAB_REPORT');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [facility, setFacility] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dateMsg = date ? dobError(date)?.replace('Date of birth', 'The date') ?? null : null;
  const name = title.trim() || RECORD_TYPE_LABEL[type];

  const reset = () => {
    setTitle('');
    setDate('');
    setFacility('');
    setError(null);
  };

  const upload = () => {
    if (!file || dateMsg) return;
    setBusy(true);
    setError(null);
    const [d, m, y] = date.split('/');
    void recordsStore
      .upload(
        {
          recordType: type,
          title: name,
          ...(date ? { documentDate: `${y}-${m}-${d}` } : {}),
          ...(facility.trim() ? { issuingFacility: facility.trim() } : {}),
        },
        file,
      )
      .then((res) => {
        setBusy(false);
        if (typeof res === 'string') {
          setError(res);
          return;
        }
        reset();
        onDone(res.status === 'QUARANTINED' ? `${res.title} uploaded. It is being checked before it can be opened.` : `${res.title} uploaded`);
      });
  };

  return (
    <Portal>
      <Dialog visible={!!file} onDismiss={busy ? undefined : onClose}>
        <Dialog.Title>Save to your records</Dialog.Title>
        <Dialog.ScrollArea style={styles.dialogArea}>
          <View style={styles.dialog}>
            <Text variant="bodySmall">
              {file ? `${file.name} · ${formatBytes(file.sizeBytes)}` : ''}
            </Text>
            <Text variant="labelLarge">What is it?</Text>
            <View style={styles.chips}>
              {UPLOAD_TYPES.map((t) => (
                <Chip key={t} selected={type === t} showSelectedCheck={false} mode={type === t ? 'flat' : 'outlined'} onPress={() => setType(t)} compact>
                  {RECORD_TYPE_LABEL[t]}
                </Chip>
              ))}
            </View>
            <TextInput mode="outlined" label="Title" placeholder={RECORD_TYPE_LABEL[type]} value={title} onChangeText={(t) => setTitle(t.slice(0, 200))} />
            <View>
              <TextInput
                mode="outlined"
                label="Date on the paper (optional)"
                placeholder="DD/MM/YYYY"
                value={date}
                onChangeText={(t) => setDate(maskDob(t))}
                keyboardType="number-pad"
                error={!!dateMsg}
              />
              <HelperText type="error" visible={!!dateMsg}>
                {dateMsg}
              </HelperText>
            </View>
            <TextInput mode="outlined" label="Lab, hospital or doctor (optional)" value={facility} onChangeText={(t) => setFacility(t.slice(0, 200))} />
            {error ? (
              <HelperText type="error" visible>
                {error}
              </HelperText>
            ) : null}
          </View>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onPress={upload} loading={busy} disabled={busy || !!dateMsg}>
            {busy ? 'Uploading…' : 'Upload'}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  upload: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radius.lg,
  },
  uploadIcon: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  uploadActions: { flexDirection: 'row', gap: spacing.sm, marginTop: -spacing.md },
  list: { gap: spacing.sm },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  privacy: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  dialogArea: { paddingHorizontal: 0 },
  dialog: { gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
