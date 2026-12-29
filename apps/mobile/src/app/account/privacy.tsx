import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, Divider, HelperText, List, Portal, Switch, Text, TextInput } from 'react-native-paper';

import { Group, SubScreen } from '@/components/sub-screen';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ApiError, errorMessage, USE_MOCK_API } from '@/lib/api/client';
import { privacyApi } from '@/lib/api/privacy';
import { formatDate } from '@/lib/appointments-store';
import { useRequest } from '@/lib/use-request';
import { spacing } from '@/theme';

const deleteError = (err: unknown) => {
  if (err instanceof ApiError) {
    if (err.status === 400 && /password/i.test(err.message)) return 'That password is not right.';
    if (err.code === 'DELETION_ALREADY_REQUESTED') return 'You have already asked us to delete your account.';
  }
  return errorMessage(err);
};

export default function PrivacyScreen() {
  const { colors } = useAppTheme();
  const [biometric, setBiometric] = useState(false);
  const [analytics, setAnalytics] = useState(true);
  const [snack, setSnack] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const [busy, setBusy] = useState<'export' | 'delete' | 'cancel' | null>(null);

  const request = useRequest(privacyApi.deletionRequest, { auto: [] });
  const pending = request.data?.status === 'PENDING' ? request.data : null;

  const download = async () => {
    setBusy('export');
    try {
      await privacyApi.exportMyData();
    } catch (err) {
      setSnack(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const closeDelete = () => {
    setDeleteOpen(false);
    setTyped('');
    setPassword('');
    setReason('');
    setFormError(null);
  };

  const confirmDelete = async () => {
    setFormError(null);
    setBusy('delete');
    try {
      const r = await privacyApi.requestDeletion(password, reason.trim() || undefined);
      request.setData(r);
      closeDelete();
      setSnack('Request sent. We will delete your account after checking it.');
    } catch (err) {
      setFormError(deleteError(err));
    } finally {
      setBusy(null);
    }
  };

  const cancelDelete = async () => {
    setBusy('cancel');
    try {
      await privacyApi.cancelDeletion();
      request.setData(null);
      setSnack('Your account will not be deleted.');
    } catch (err) {
      setSnack(errorMessage(err));
    } finally {
      setBusy(null);
      setCancelOpen(false);
    }
  };

  return (
    <SubScreen snackbar={snack} onDismissSnackbar={() => setSnack(null)}>
      {pending ? (
        <View style={[styles.banner, { backgroundColor: colors.errorContainer }]}>
          <Text variant="titleSmall" style={{ color: colors.onErrorContainer }}>
            Account deletion requested
          </Text>
          <Text variant="bodySmall" style={{ color: colors.onErrorContainer }}>
            You asked on {formatDate(pending.requestedAt)}. Our team will delete your account after checking the
            request. You can still use the app until then.
          </Text>
          <Button mode="outlined" compact onPress={() => setCancelOpen(true)} style={styles.bannerButton}>
            Keep my account
          </Button>
        </View>
      ) : null}

      {USE_MOCK_API ? (
        <Group label="Security">
          <List.Item
            title="Unlock with fingerprint / Face ID"
            left={(p) => <List.Icon {...p} icon="fingerprint" color={colors.primary} />}
            right={() => <Switch value={biometric} onValueChange={setBiometric} />}
          />
          <Divider />
          <List.Item
            title="Change PIN"
            left={(p) => <List.Icon {...p} icon="form-textbox-password" color={colors.primary} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => setSnack('PIN change will be available after login is connected')}
          />
          <Divider />
          <List.Item
            title="Logged-in devices"
            description="This phone · Dhaka"
            left={(p) => <List.Icon {...p} icon="cellphone-lock" color={colors.primary} />}
            right={(p) => <List.Icon {...p} icon="chevron-right" />}
            onPress={() => setSnack('Only this device is logged in')}
          />
        </Group>
      ) : null}

      <Group label="Your data">
        <List.Item
          title="Download my data"
          description={
            busy === 'export'
              ? 'Preparing your file…'
              : 'Your profile, records list, prescriptions, readings and appointments as one file'
          }
          descriptionNumberOfLines={2}
          disabled={busy === 'export'}
          left={(p) => <List.Icon {...p} icon="download-outline" color={colors.primary} />}
          onPress={() => void download()}
        />
        {USE_MOCK_API ? (
          <>
            <Divider />
            <List.Item
              title="Share anonymous usage data"
              description="Helps us improve the app. No medical data."
              left={(p) => <List.Icon {...p} icon="chart-box-outline" color={colors.primary} />}
              right={() => <Switch value={analytics} onValueChange={setAnalytics} />}
            />
          </>
        ) : null}
        <Divider />
        <List.Item
          title="Privacy policy"
          left={(p) => <List.Icon {...p} icon="file-document-outline" color={colors.primary} />}
          right={(p) => <List.Icon {...p} icon="chevron-right" />}
          onPress={() => router.push('/legal/privacy')}
        />
      </Group>

      {pending ? null : (
        <View style={styles.danger}>
          <Button
            mode="outlined"
            icon="delete-outline"
            textColor={colors.error}
            style={{ borderColor: colors.error }}
            disabled={request.loading}
            onPress={() => setDeleteOpen(true)}>
            Delete my account
          </Button>
          <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant, textAlign: 'center' }}>
            Records doctors are legally required to keep may be retained as required by law.
          </Text>
        </View>
      )}

      <Portal>
        <Dialog visible={deleteOpen} onDismiss={closeDelete}>
          <Dialog.Icon icon="alert-octagon-outline" color={colors.error} />
          <Dialog.Title style={styles.center}>Delete account?</Dialog.Title>
          <Dialog.Content style={styles.dialog}>
            <Text variant="bodyMedium">
              We will delete your profile, records and chat history after checking your request. This cannot be undone.
            </Text>
            <TextInput
              mode="outlined"
              label="Your password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
            />
            <TextInput
              mode="outlined"
              label="Why are you leaving? (optional)"
              value={reason}
              onChangeText={setReason}
              maxLength={500}
            />
            <TextInput
              mode="outlined"
              label='Type "DELETE" to confirm'
              value={typed}
              onChangeText={setTyped}
              autoCapitalize="characters"
            />
            {formError ? (
              <HelperText type="error" visible padding="none">
                {formError}
              </HelperText>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={closeDelete}>Cancel</Button>
            <Button
              textColor={colors.error}
              loading={busy === 'delete'}
              disabled={typed !== 'DELETE' || !password || busy === 'delete'}
              onPress={() => void confirmDelete()}>
              Delete
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog visible={cancelOpen} onDismiss={() => setCancelOpen(false)}>
          <Dialog.Title>Keep your account?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">We will cancel your deletion request. Nothing will be deleted.</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setCancelOpen(false)}>Back</Button>
            <Button loading={busy === 'cancel'} disabled={busy === 'cancel'} onPress={() => void cancelDelete()}>
              Keep my account
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  banner: { gap: spacing.sm, padding: spacing.md, borderRadius: 12 },
  bannerButton: { alignSelf: 'flex-start' },
  danger: { gap: spacing.sm },
  center: { textAlign: 'center' },
  dialog: { gap: spacing.md },
});
