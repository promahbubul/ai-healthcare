import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Avatar, Button, Dialog, Divider, List, Portal, Switch, Text } from 'react-native-paper';

import { DisclaimerBanner } from '@/components/disclaimer-banner';
import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { aiApi } from '@/lib/api/ai';
import { errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { recordTools, type DoctorAccess } from '@/lib/record-tools';
import { shortDate } from '@/lib/records-store';
import { spacing } from '@/theme';

const initialsOf = (name: string) =>
  name
    .replace(/^Dr\.?\s*/i, '')
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

/**
 * Consent management: the doctors who can see the patient's records right now
 * (shares across all records, GET /medical-records/shares), stop sharing with one
 * doctor at once (POST /medical-records/shares/revoke), and the AI consent.
 */
export default function ConsentScreen() {
  const { colors } = useAppTheme();
  const [access, setAccess] = useState<DoctorAccess[] | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  const loadAccess = useCallback(() => {
    recordTools.allShares().then(
      (list) => {
        setAccess(list);
        setAccessError(null);
      },
      (err: unknown) => setAccessError(errorMessage(err)),
    );
  }, []);
  // shares may change on a record screen: read again whenever this screen shows
  useFocusEffect(loadAccess);
  const [aiUse, setAiUse] = useState<boolean | null>(USE_MOCK_API ? true : null);
  const [aiBusy, setAiBusy] = useState(false);

  // real API: the patient's AI consent (needed for the assistant and the AI tools)
  useEffect(() => {
    if (USE_MOCK_API) return;
    aiApi.consent().then(
      (c) => setAiUse(c.granted),
      () => setAiUse(false),
    );
  }, []);

  const changeAi = (on: boolean) => {
    if (USE_MOCK_API) {
      setAiUse(on);
      return;
    }
    setAiBusy(true);
    (on ? aiApi.grantConsent() : aiApi.revokeConsent()).then(
      (c) => {
        setAiBusy(false);
        setAiUse(c.granted);
        setSnack(c.granted ? 'AI features turned on' : 'AI features turned off');
      },
      (err: unknown) => {
        setAiBusy(false);
        setSnack(errorMessage(err));
      },
    );
  };
  const [confirm, setConfirm] = useState<DoctorAccess | null>(null);
  const [snack, setSnack] = useState<string | null>(null);

  const withdraw = async () => {
    const target = confirm;
    if (!target?.doctor.id) return;
    setRevoking(true);
    try {
      await recordTools.revokeDoctor(target.doctor.id);
      setSnack(`${target.doctor.fullName} can no longer see your records`);
      loadAccess();
    } catch (err) {
      setSnack(errorMessage(err));
    } finally {
      setRevoking(false);
      setConfirm(null);
    }
  };

  return (
    <SubScreen snackbar={snack} onDismissSnackbar={() => setSnack(null)}>
      <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
        Doctors see only the records you share with them, until the date you chose. You can stop sharing any time; it
        takes effect immediately. To share a record, open it in Records.
      </Text>

      <Group label="Doctors with access">
        {access === null && !accessError ? <ActivityIndicator style={styles.loading} /> : null}
        {accessError ? (
          <List.Item
            title="Could not load"
            description={accessError}
            left={(p) => <List.Icon {...p} icon="alert-circle-outline" color={colors.error} />}
            right={(p) => <List.Icon {...p} icon="refresh" />}
            onPress={loadAccess}
          />
        ) : null}
        {access?.length === 0 ? (
          <List.Item
            title="No doctor can see your records"
            description="Open a record in Records and tap Share with a doctor"
            left={(p) => <List.Icon {...p} icon="shield-lock-outline" color={colors.primary} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => router.navigate('/records')}
          />
        ) : null}
        {access?.map((a, i) => (
          <View key={a.doctor.id ?? a.doctor.fullName}>
            {i > 0 ? <Divider /> : null}
            <List.Accordion
              title={a.doctor.fullName}
              description={[
                a.doctor.specialty,
                `${a.records.length} ${a.records.length === 1 ? 'record' : 'records'} · since ${shortDate(a.since)}`,
              ]
                .filter(Boolean)
                .join(' · ')}
              descriptionNumberOfLines={2}
              left={() => (
                <Avatar.Text
                  size={40}
                  label={initialsOf(a.doctor.fullName)}
                  style={[styles.avatar, { backgroundColor: colors.primaryContainer }]}
                  color={colors.onPrimaryContainer}
                />
              )}>
              {a.records.map((r) => (
                <List.Item
                  key={r.shareId}
                  title={r.title}
                  description={r.expiresAt ? `Until ${shortDate(r.expiresAt)}` : 'No end date'}
                  left={(p) => <List.Icon {...p} icon="file-document-outline" />}
                  onPress={() => router.push({ pathname: '/records/[id]', params: { id: r.recordId } })}
                />
              ))}
              {a.doctor.id ? (
                <View style={styles.revokeRow}>
                  <Button mode="outlined" icon="shield-off-outline" textColor={colors.error} onPress={() => setConfirm(a)}>
                    Stop sharing with this doctor
                  </Button>
                </View>
              ) : null}
            </List.Accordion>
          </View>
        ))}
      </Group>

      <Group label="AI features">
        <List.Item
          title="Use AI features"
          description="AI assistant, symptom check, medicine check and guide. What you send is processed privately and never used to train models."
          descriptionNumberOfLines={4}
          left={(p) => <List.Icon {...p} icon="robot-outline" color={colors.primary} />}
          right={() => <Switch value={!!aiUse} disabled={aiUse === null || aiBusy} onValueChange={changeAi} accessibilityLabel="Use AI features" />}
        />
      </Group>

      <DisclaimerBanner compact />

      <Portal>
        <Dialog visible={!!confirm} onDismiss={() => setConfirm(null)}>
          <Dialog.Icon icon="shield-off-outline" />
          <Dialog.Title style={styles.center}>Withdraw access?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">
              {confirm?.doctor.fullName} will no longer see {confirm?.records.length === 1 ? 'the record' : `the ${confirm?.records.length} records`}{' '}
              you shared. Notes and prescriptions they wrote for you stay in your history.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirm(null)}>Cancel</Button>
            <Button textColor={colors.error} onPress={() => void withdraw()} loading={revoking} disabled={revoking}>
              Stop sharing
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  avatar: { marginLeft: spacing.sm },
  loading: { margin: spacing.lg },
  revokeRow: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, alignItems: 'flex-start' },
  center: { textAlign: 'center' },
});
